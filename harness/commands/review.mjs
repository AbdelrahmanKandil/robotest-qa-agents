import { readFileSync } from 'node:fs';
import { addReview, addHeal, listReviews } from '../lib/ledger.mjs';

export async function reviewCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (sub === 'add') {
    if (!a.by) { console.error('review add needs --by <reviewer agent>'); return 2; }
    const findings = a.findings ? JSON.parse(readFileSync(inputPath(a.findings), 'utf8')) : [];
    const rec = a.kind === 'heal'
      ? addHeal(root, { artifact: a.artifact, fingerprint: a.fingerprint, assumption: a.assumption, summary: a.summary, verdict: a.verdict ?? 'noted', findings, by: a.by, author: a.author })
      : addReview(root, { kind: a.kind, artifact: a.artifact, verdict: a.verdict, summary: a.summary, findings, by: a.by, author: a.author });
    console.log(`${rec.id}  ${rec.kind}  ${rec.verdict}  ${rec.artifact ?? '-'}  sha ${rec.sha ?? '-'}`);
    return 0;
  }
  if (sub === 'list' || !sub) {
    const rows = listReviews(root, { artifact: a.artifact, kind: a.kind, since: a.since });
    if (a.json) { console.log(JSON.stringify(rows, null, 2)); return 0; }
    if (!rows.length) { console.log('no reviews recorded'); return 0; }
    for (const r of rows) console.log(`${r.at}  ${r.kind.padEnd(8)} ${r.verdict.padEnd(17)} ${(r.by ?? 'unsigned').padEnd(16)} ${(r.artifact ?? '-').padEnd(40)} ${r.summary}`);
    return 0;
  }
  console.error('review needs add or list');
  return 2;
}
