import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

// The review ledger: append-only, one JSON object per line. A review is a statement about
// a version of a file, so the artifact's hash is recorded with it. Editing the file later
// invalidates the review instead of silently inheriting it.
const file = (cwd) => join(cwd, '.qa/reviews.jsonl');

export const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16);

export function addReview(cwd, { kind, artifact, verdict, summary, findings = [], by, author, extra = {} }) {
  if (!kind || !verdict || !summary) throw new Error('review needs --kind, --verdict and --summary');
  // A review is a statement by someone. Without a name it cannot be checked against the author,
  // and an approval nobody signed is the thing this ledger exists to prevent.
  if (!by) throw new Error('review needs --by <reviewer>: an unsigned review cannot be checked for self-approval');
  if (author && by === author) throw new Error(`refused: ${by} wrote the artifact and cannot approve it. A second agent reviews it, or a person records the decision.`);
  const abs = artifact ? resolve(cwd, artifact) : null;
  const record = {
    id: `RV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    kind,
    artifact: artifact ?? null,
    sha: abs && existsSync(abs) ? sha256(abs) : null,
    verdict,
    summary,
    by,
    author: author ?? null,
    findings,
    ...extra,
  };
  mkdirSync(join(cwd, '.qa'), { recursive: true });
  appendFileSync(file(cwd), JSON.stringify(record) + '\n');
  return record;
}

export function listReviews(cwd, { artifact, kind, since } = {}) {
  const path = file(cwd);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((r) => (!artifact || r.artifact === artifact) && (!kind || r.kind === kind) && (!since || r.at >= since));
}

// A review counts only if it still matches the artifact's current bytes and was not signed by
// the agent that produced the run.
export function approvedFor(cwd, artifact, kind = 'artifact', { notBy = null } = {}) {
  const abs = resolve(cwd, artifact);
  const current = existsSync(abs) ? sha256(abs) : null;
  return listReviews(cwd, { artifact, kind }).some((r) => r.verdict === 'approved' && r.sha === current && r.by && r.by !== notBy);
}

// A heal needs a changed assumption after two attempts on the same failure fingerprint.
// Otherwise it is a retry with a nicer name, and the third attempt is the one that hides a
// real defect.
export function addHeal(cwd, { artifact, fingerprint, assumption, summary, verdict = 'noted', findings = [], by, author }) {
  if (!fingerprint || !assumption) throw new Error('a heal needs --fingerprint and --assumption');
  const prior = listReviews(cwd, { artifact, kind: 'heal' }).filter((r) => r.fingerprint === fingerprint);
  if (prior.length >= 2 && prior.at(-1).assumption === assumption) {
    throw new Error(`reflection required: ${prior.length} heals on fingerprint ${fingerprint} with the same assumption. Record what you compared, what you changed in the approach, and the command that proves it, then heal again.`);
  }
  return addReview(cwd, { kind: 'heal', artifact, verdict, summary, findings, by, author, extra: { fingerprint, assumption } });
}
