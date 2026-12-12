import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

// Every story owns one folder. A run never scatters a story's material elsewhere without a
// link back here, and every fact the artifacts depend on has a decision record with the
// words and the date, or it shows up as missing.
export const FILES = ['story.json', 'story.md', 'acceptance.md', 'cases.json', 'plan.md'];
const dir = (cwd, key) => resolve(cwd, '.qa/stories', key);

export function openStory({ cwd, key }) {
  const d = dir(cwd, key);
  mkdirSync(d, { recursive: true });
  for (const f of ['decisions.jsonl', 'reviews.jsonl', 'links.jsonl']) {
    const p = join(d, f);
    if (!existsSync(p)) writeFileSync(p, '');
  }
  const index = { key, schema: 'robotest-qa-agents/story@1', links: [], decisions: 0, updated_at: new Date().toISOString() };
  writeFileSync(join(d, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return { dir: relative(cwd, d) };
}

// `who` and `said` are the point: a decision without the person and their words is a guess
// with a timestamp.
export function recordDecision({ cwd, key, who, said, about, date = new Date().toISOString() }) {
  if (!who || !said) throw new Error('a decision needs who said it and the words');
  const d = dir(cwd, key);
  mkdirSync(d, { recursive: true });
  const rec = { id: `D-${Date.now().toString(36)}`, date, who, said, about: about ?? null };
  appendFileSync(join(d, 'decisions.jsonl'), JSON.stringify(rec) + '\n');
  return rec;
}

export function link({ cwd, key, kind, path, note = null }) {
  const d = dir(cwd, key);
  mkdirSync(d, { recursive: true });
  const rec = { kind, path, note, at: new Date().toISOString() };
  appendFileSync(join(d, 'links.jsonl'), JSON.stringify(rec) + '\n');
  return rec;
}

const readLines = (p) => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

// Enforceable: the folder exists and is complete, every case that declares an assumption has
// a decision record, and every linked path still exists.
export function checkStory({ cwd, key }) {
  const d = dir(cwd, key);
  const problems = [];
  for (const f of FILES) if (!existsSync(join(d, f))) problems.push(`missing ${f}`);
  const decisions = readLines(join(d, 'decisions.jsonl'));
  const links = readLines(join(d, 'links.jsonl'));
  let cases = [];
  try { cases = JSON.parse(readFileSync(join(d, 'cases.json'), 'utf8')).cases ?? []; } catch { /* reported above */ }
  for (const c of cases) {
    for (const a of c.assumes ?? []) {
      if (!decisions.some((x) => (x.about ?? '') === a || (x.said ?? '').includes(a))) problems.push(`${c.id} assumes "${a}" with no decision record`);
    }
  }
  for (const l of links) if (!existsSync(resolve(cwd, l.path))) problems.push(`link ${l.path} does not exist`);
  return { dir: relative(cwd, d), problems, decisions: decisions.length, links: links.length, cases: cases.length };
}
