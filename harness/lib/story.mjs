import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';

// Story state: the hash of the story the artifacts were built from, plus the hash of each
// artifact. `status` exits non-zero when the story moved under a plan that was not updated,
// which is how CI refuses a stale plan instead of passing it.
const stateFile = (dir) => join(dir, 'state.json');
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 16);

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.json') || p.endsWith('.md') ? [p] : [];
  });
}

export function sync({ cwd, story, artifacts }) {
  const dir = resolve(cwd, artifacts);
  mkdirSync(dir, { recursive: true });
  const storyAbs = resolve(cwd, story);
  if (!existsSync(storyAbs)) throw new Error(`story not found: ${story}`);
  const prev = existsSync(stateFile(dir)) ? JSON.parse(readFileSync(stateFile(dir), 'utf8')) : null;
  const current = {
    story: { path: relative(cwd, storyAbs), sha: hash(storyAbs) },
    artifacts: Object.fromEntries(walk(dir).filter((p) => !p.endsWith('state.json')).map((p) => [relative(dir, p), hash(p)])),
    at: new Date().toISOString(),
  };
  writeFileSync(stateFile(dir), JSON.stringify(current, null, 2) + '\n');
  const storyChanged = prev ? prev.story.sha !== current.story.sha : true;
  const artifactChanges = prev
    ? Object.keys(current.artifacts).filter((k) => prev.artifacts?.[k] !== current.artifacts[k])
    : Object.keys(current.artifacts);
  return { storyChanged, artifactChanges, dir: relative(cwd, dir), current };
}

export function status({ cwd, artifacts }) {
  const dir = resolve(cwd, artifacts);
  const path = stateFile(dir);
  if (!existsSync(path)) return { known: false, stale: true, reason: 'no state.json; run story sync' };
  const state = JSON.parse(readFileSync(path, 'utf8'));
  const storyAbs = resolve(cwd, state.story.path);
  if (!existsSync(storyAbs)) return { known: true, stale: true, reason: `story moved: ${state.story.path}` };
  const now = hash(storyAbs);
  return { known: true, stale: now !== state.story.sha, reason: now !== state.story.sha ? 'the story changed since the last sync' : 'current', recorded_at: state.at };
}
