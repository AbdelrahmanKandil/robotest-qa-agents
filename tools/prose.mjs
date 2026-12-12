#!/usr/bin/env node
// The prose rules, checked. Docs and agent files are read by people deciding whether to trust
// this repo, and a page that sounds like a brochure costs more trust than it buys.
//
//   node tools/prose.mjs            check
//   node tools/prose.mjs --list     one line per finding
//
// The rules are mechanical on purpose: a machine can find a word, and cannot tell you whether
// a paragraph says something. Code fences and inline code are skipped, because `--force` is
// not an em dash.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const list = process.argv.includes('--list');

const TARGETS = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'CLAUDE.md', 'demo/README.md'];

// Words that make a sentence longer without making it say more.
const WORDS = [
  'delve', 'crucial', 'pivotal', 'vibrant', 'leverage', 'leverages', 'leveraging', 'streamline',
  'streamlined', 'holistic', 'nuanced', 'comprehensive', 'robust', 'seamless', 'seamlessly',
  'foster', 'empower', 'elevate', 'garner', 'intricate', 'showcase', 'groundbreaking',
  'renowned', 'profound', 'boasts', 'utilize', 'utilizes', 'facilitate', 'myriad', 'tapestry',
  'testament', 'synergy', 'best-in-class', 'cutting-edge', 'game-changer', 'revolutionize',
  'supercharge', 'unlock', 'harness the power', 'effortless', 'world-class', 'turnkey',
];

// Phrases that pad a claim or hedge it into nothing.
const PHRASES = [
  'not just', 'not only', 'it is worth noting', "it's worth noting", 'it is important to note',
  'in order to', 'at the end of the day', "in today's", 'when it comes to', 'a wide range of',
  'plays a key role', 'plays a critical role', 'serves as', 'is designed to', 'allows you to',
  "here's what", 'let me know', 'i hope this helps', 'needless to say', 'in the realm of',
  'a testament to', 'the fact that', 'due to the fact', 'in terms of', 'as a matter of fact',
  'it should be noted', 'please note that', 'we are excited', 'dive into', "let's dive",
];

const RULES = [
  // A table uses a dash as "nothing here". That is a symbol, not a sentence, so table rows are
  // dropped before the dash rules run.
  { id: 'em dash', test: (t) => [...t.replace(/^\|.*$/gm, '').matchAll(/—/g)].length, message: 'use a comma or a full stop' },
  { id: 'en dash in prose', test: (t) => [...t.replace(/^\|.*$/gm, '').matchAll(/ – /g)].length, message: 'use a comma or a full stop' },
  ...WORDS.map((w) => ({
    id: `word: ${w}`,
    test: (t) => [...t.matchAll(new RegExp(`\\b${w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'gi'))].length,
    message: 'say the plain thing',
  })),
  ...PHRASES.map((p) => ({
    id: `phrase: ${p}`,
    test: (t) => [...t.matchAll(new RegExp(p.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'), 'gi'))].length,
    message: 'cut it and keep the claim',
  })),
  {
    id: 'long sentence',
    message: 'split it',
    warnOnly: true,
    // A sentence over 32 words is usually two sentences that were never separated.
    test: (t) => t.split(/(?<=[.!?])\s+/).filter((sentence) => sentence.trim().split(/\s+/).length > 32).length,
  },
];

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.md') || entry.endsWith('.tmpl')) out.push(full);
  }
  return out;
}

const files = [
  ...TARGETS.map((f) => join(root, f)),
  ...walk(join(root, 'content')).filter((f) => !f.includes('/assets/')),
  ...walk(join(root, 'src')),
].filter((f) => { try { return statSync(f).isFile(); } catch { return false; } });

// Prose only: drop fenced blocks, inline code and link targets.
const prose = (text) => text
  .replace(/```[\s\S]*?```/g, '')
  .replace(/`[^`\n]+`/g, '')
  .replace(/\]\([^)]+\)/g, ']');

let errors = 0;
let warnings = 0;
const perRule = new Map();
const perFile = [];

for (const file of files) {
  const text = prose(readFileSync(file, 'utf8'));
  let fileErrors = 0;
  let fileWarnings = 0;
  for (const rule of RULES) {
    const hits = rule.test(text);
    if (!hits) continue;
    const counts = perRule.get(rule.id) ?? 0;
    perRule.set(rule.id, counts + hits);
    if (rule.warnOnly) { warnings += hits; fileWarnings += hits; }
    else { errors += hits; fileErrors += hits; }
    if (list) {
      const lines = text.split('\n');
      lines.forEach((line, i) => {
        const one = rule.test(line);
        if (one) console.log(`${relative(root, file)}:${i + 1}  ${rule.id}  ${rule.message}`);
      });
    }
  }
  if (fileErrors || fileWarnings) perFile.push({ file: relative(root, file), errors: fileErrors, warnings: fileWarnings });
}

perFile.sort((a, b) => b.errors - a.errors || b.warnings - a.warnings);
for (const row of perFile.slice(0, 15)) {
  console.log(`${String(row.errors).padStart(4)}  ${String(row.warnings).padStart(3)}  ${row.file}`);
}
console.log(`\n${files.length} files, ${errors} to fix, ${warnings} to look at`);
for (const [id, n] of [...perRule].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`  ${String(n).padStart(4)}  ${id}`);
if (errors) {
  console.error(`\nprose: ${errors} sentences still say it the long way. Run with --list to see the lines.`);
  process.exit(1);
}
