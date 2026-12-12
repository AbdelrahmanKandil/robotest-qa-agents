#!/usr/bin/env node
// Names we do not use, anywhere in the tree.
//
// WHY THIS FILE EXISTS: this repository was built after its author read an internal delivery
// framework at work. Nothing was copied from it, and the whole point of that discipline is that
// a reader of this repo never has to take that on trust. These are the names, paths and phrases
// that identify that framework: its product name, the vendored skills it ships, its agent names,
// its file layout and a few of its distinctive phrases. If one of them appears here, the check
// fails and the change is reworded before it lands.
//
// Do not delete this list because it looks like noise, and do not shorten it because a word
// seems generic. Every entry is a word a future contributor could reach for honestly, which is
// exactly how a name travels by accident. If something genuinely needs one of these words, add
// it to EXEMPT with the reason, so the exception is visible instead of the rule being weakened.
//
//   node tools/check-names.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { isEntry, repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);

// Product and organisation names.
const PRODUCTS = ['orbit', 'ai-sdlc-kit', 'ai-sdlc', 'vois', 'vodafone'];

// Vendored skills and tools it ships or depends on.
const VENDORED = ['speckit', 'caveman', 'cavecrew', 'wayfinder', 'i-have-adhd', 'rtk', 'graphify'];

// Its agent names. The generic ones ("review agent", "security agent") are left out on purpose:
// they are ordinary English and banning them would teach contributors to ignore this check.
const THEIR_AGENTS = [
  'extract knowledge', 'monorepo knowledge', 'update knowledge', 'refinement agent',
  'speckit planning', 'git hygiene', 'dora metrics', 'automation test team',
  'technical design agent', 'update constitution', 'validate knowledge', 'setup monorepo',
  'native-to-react-native', 'monorepo routing gate',
];

// Its skill names, where the name is not a phrase we would invent ourselves.
const THEIR_SKILLS = [
  'testing-frameworks', 'writing-for-agents', 'workflow-profiles', 'agent-routines', 'skill-catalog',
  'tool-capabilities', 'framework-coding-standards', 'knowledge-graph-navigation',
  'mobile-performance-optimizer', 'knowledge-extraction', 'improve-codebase-architecture',
  'code-simplification', 'deprecation-and-migration', 'standing-rules', 'regression-hunter',
  'flaky-test-detective', 'useless-test-pruner', 'logic-gap-finder', 'edge-case-fuzzer',
  'contract-drift', 'dead-code-unifier', 'logic-simplifier', 'abstraction-police',
  'abstraction-improver', 'internal-only-shipper', 'dep-cve-sweep', 'session-handoff',
  'agent-memory', 'framework-map',
];
// Left out on purpose, because they are ordinary industry terms rather than identifying names:
// "test management" is what Xray and Zephyr are, "test data management" is a QA practice, "code
// reviewer" is a job title, and "opt-in features" is a docs heading anyone would write.

// Its file layout, and the phrases its documents repeat.
const THEIR_SHAPES = [
  '.ai/skills', '.ai/agents', 'standards/org', 'standards/project', '.specify',
  'shared-agent-guidance', 'shared-agent-result', 'agent-activity-logging', 'governance.yaml',
  'copilot-context.json', 'skills-lock', 'workflow-profile.json', 'design-profile',
  'autonomy contract', 'activity-log finalization', 'harness preservation',
  'deterministic context routing', 'constitution gate', 'article ix', 'canary',
  'grilling', 'scratchpad',
];

export const RESERVED = [...PRODUCTS, ...VENDORED, ...THEIR_AGENTS, ...THEIR_SKILLS, ...THEIR_SHAPES];

// A path that legitimately needs one of these words goes here with the reason.
export const EXEMPT = [];

const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|mp4|mov|webm|woff2?|zip|gz|pdf|excalidraw)$/i;
// docs/ is generated from content/ and src/, both of which are scanned, so reading it would only
// report the same word twice and would fail a build that runs before `npm run docs` catches up.
const SKIP_DIRS = new Set(['.git', 'node_modules', 'demo/frames', 'docs']);

// A hyphen and a space are the same separator, so "workflow-profiles" and "workflow profiles"
// both match. Single words match on a word boundary, so "orbit" does not fire inside "orbital".
const patternFor = (term) => {
  const parts = term.split(/[-\s]+/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![a-z0-9])${parts.join('[-\\s]+')}(?![a-z0-9])`, 'i');
};
const PATTERNS = RESERVED.map((term) => ({ term, re: patternFor(term) }));

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const rel = relative(root, full).split('\\').join('/');
    if (SKIP_DIRS.has(rel) || SKIP_DIRS.has(entry)) continue;
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function checkReservedNames(rootDir = root) {
  const self = relative(rootDir, new URL(import.meta.url).pathname).split('\\').join('/');
  const files = walk(rootDir).filter((f) => !BINARY.test(f));
  const problems = [];
  const seen = new Set();
  for (const file of files) {
    const rel = relative(rootDir, file).split('\\').join('/');
    if (rel === self) continue; // the list itself has to name them
    if (EXEMPT.some((e) => rel === e.path)) continue;
    // A file or folder named after one of them is the same collision as a line of prose.
    for (const segment of rel.split('/')) {
      for (const { term, re } of PATTERNS) {
        const key = `${rel}::${term}`;
        if (re.test(segment) && !seen.has(key)) {
          seen.add(key);
          problems.push(`${rel}: the path itself uses "${term}"`);
        }
      }
    }
    let text;
    try { text = readFileSync(file, 'utf8'); } catch { continue; }
    if (text.includes('\u0000')) continue;
    text.split('\n').forEach((line, i) => {
      for (const { term, re } of PATTERNS) {
        const key = `${rel}:${i + 1}:${term}`;
        if (re.test(line) && !seen.has(key)) {
          seen.add(key);
          problems.push(`${rel}:${i + 1}: uses "${term}"`);
        }
      }
    });
  }
  return { problems, files: files.length, terms: RESERVED.length };
}

if (isEntry(import.meta.url)) {
  const { problems, files, terms } = checkReservedNames(root);
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`\nnames: ${problems.length} hit(s) across ${files} files. Reword them, or add an exemption with a reason in tools/check-names.mjs.`);
    process.exit(1);
  }
  console.log(`names: ${terms} reserved names and phrases, none of them in ${files} files`);
}
