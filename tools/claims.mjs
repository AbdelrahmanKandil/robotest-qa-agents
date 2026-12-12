// A number in the README is a claim. This derives the real ones from the tree and fails the
// build when a document disagrees with what is on disk, so the count cannot drift again.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { LEARN } from './site/nav.mjs';

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, 'twenty-one': 21, 'twenty-two': 22 };

export function counts(root) {
  const agents = readdirSync(join(root, 'src/agents')).filter((f) => f.endsWith('.md'));
  const core = agents.filter((f) => /^layer: core$/m.test(readFileSync(join(root, 'src/agents', f), 'utf8')));
  const framework = agents.filter((f) => /^layer: framework$/m.test(readFileSync(join(root, 'src/agents', f), 'utf8')));
  const skills = readdirSync(join(root, 'src/skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).length;
  return { agents: agents.length, core: core.length, framework: framework.length, skills };
}

const CLAIMS = [
  { file: 'README.md', re: /A QA team for AI coding agents: (\w+) core agents/, key: 'core' },
  { file: 'README.md', re: /\*\*Core pipeline, (\d+) agents\*\*/, key: 'core' },
  { file: 'README.md', re: /\*\*Framework specialists, (\d+) agents\*\*/, key: 'framework' },
  { file: 'content/09-pipeline.md', re: /\*\*Core \((\d+) agents\)\*\*/, key: 'core' },
  { file: 'content/09-pipeline.md', re: /\*\*Framework specialists \((\d+) agents\)\*\*/, key: 'framework' },
];

export function checkClaims(root) {
  const real = counts(root);
  const problems = [];
  for (const c of CLAIMS) {
    const text = readFileSync(join(root, c.file), 'utf8');
    // A claim that is no longer stated is not a failure: this check guards numbers that are
    // written down, it does not force prose to keep carrying a count.
    const m = c.re.exec(text);
    if (!m) continue;
    const stated = /^\d+$/.test(m[1]) ? Number(m[1]) : WORDS[m[1]];
    if (stated !== real[c.key]) problems.push(`${c.file}: says ${m[1]} ${c.key}, tree has ${real[c.key]}`);
  }
  // The core table in the README must list every core agent, no more and no fewer.
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const from = readme.indexOf('**Core pipeline');
  const to = readme.indexOf('**Framework specialists');
  if (from >= 0 && to > from) {
    const rows = (readme.slice(from, to).match(/^\| `qa-[a-z-]+`/gm) ?? []).length;
    if (rows !== real.core) problems.push(`README core table lists ${rows} agents, tree has ${real.core} core agents`);
  }
  return { real, problems };
}


// A number that counts something the repo defines is a claim about the tree, and a spelled-out
// number is the one that drifts, because nothing derives it. "Learn the squad in five steps" sat
// next to a sidebar of seven, and "the five commands" was true of nothing.
//
// Only the phrasings that claim the whole list are read: "the five commands", "in seven steps",
// "all five tools". "Two commands, both usable without any model" counts a subset and stays true
// as the list grows, and a checker cannot tell the two apart, so it does not try.
const LISTS = [
  { noun: /^(commands?|command groups?)$/, label: 'command groups in harness/commands', count: (root) => readdirSync(join(root, 'harness/commands')).filter((f) => f.endsWith('.mjs')).length },
  { noun: /^(clis?|tools?|layouts?)$/, label: 'CLIs in qa.config.json targets', count: (root, config) => (config.targets ?? []).length },
  { noun: /^(skills?)$/, label: 'skills in src/skills', count: (root) => counts(root).skills },
  { noun: /^(steps?)$/, label: 'steps in the learn path', count: () => LEARN.length },
];

const NUMBER = `(\\d+|${Object.keys(WORDS).join('|')})`;
const TOTAL_PHRASINGS = [
  new RegExp(`\\bthe\\s+${NUMBER}\\s+([a-z -]+?)\\b`, 'gi'),
  new RegExp(`\\bin\\s+${NUMBER}\\s+(steps?)\\b`, 'gi'),
  new RegExp(`\\ball\\s+${NUMBER}\\s+([a-z -]+?)\\b`, 'gi'),
];

export function checkStatedNumbers(root, config) {
  const sources = existsSync(join(root, 'content')) ? readdirSync(join(root, 'content')).filter((f) => f.endsWith('.md')) : [];
  const files = ['README.md', 'docs/index.html', ...sources.map((f) => `content/${f}`)]
    .filter((f) => existsSync(join(root, f)));
  const problems = [];
  const seen = new Set();
  for (const file of files) {
    // Code samples and inline code are not prose.
    const text = readFileSync(join(root, file), 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
    for (const pattern of TOTAL_PHRASINGS) {
      for (const match of text.matchAll(pattern)) {
        const [phrase, token, raw] = match;
        // "the same two tools", "the other three commands": not a total.
        if (/^(same|other|remaining|last|first)\b/i.test(raw)) continue;
        const noun = raw.trim().split(/\s+/).slice(-1)[0].toLowerCase();
        const rule = LISTS.find((l) => l.noun.test(noun) || l.noun.test(raw.trim().toLowerCase()));
        if (!rule) continue;
        const stated = /^\d+$/.test(token) ? Number(token) : WORDS[token.toLowerCase()];
        if (stated === undefined) continue;
        const real = rule.count(root, config);
        const key = `${file}:${phrase}`;
        if (stated !== real && !seen.has(key)) {
          seen.add(key);
          problems.push(`${file}: says "${phrase}", but there are ${real} ${rule.label}`);
        }
      }
    }
  }
  return { problems, lists: LISTS.map((l) => ({ label: l.label, count: l.count(root, config) })) };
}
