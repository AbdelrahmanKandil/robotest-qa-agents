#!/usr/bin/env node
// Drop the team into an existing repository.
//
//   node tools/install.mjs --to ../my-app           copy the agent configs, harness and docs
//   node tools/install.mjs --to ../my-app --dry-run  show what would be written
//
// Existing files are never overwritten: a conflict is reported and the incoming file is
// written next to it with a .robotest-qa-agents suffix so you can merge by hand.
import { cpSync, existsSync, mkdirSync, readdirSync, copyFileSync, statSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const argv = process.argv.slice(2);
const to = argv.includes('--to') ? argv[argv.indexOf('--to') + 1] : null;
const dryRun = argv.includes('--dry-run');
const withHarness = !argv.includes('--no-harness');
const fwArg = argv.includes('--frameworks') ? argv[argv.indexOf('--frameworks') + 1].split(',').map((s) => s.trim()) : null;
if (!to) {
  console.error('usage: node tools/install.mjs --to <target-repo> [--dry-run] [--no-harness]');
  process.exit(2);
}
const dest = resolve(to);
if (!existsSync(dest)) {
  console.error(`no such directory: ${dest}`);
  process.exit(2);
}

const trees = ['.claude/agents', '.claude/skills', '.codex/agents', '.cursor/agents', '.agents/agents', '.agents/skills', '.opencode/agents'];
const files = ['AGENTS.md', 'qa.config.json'];
if (withHarness) trees.push('harness', 'tools');

let copied = 0;
let conflicts = 0;

function copyTree(rel) {
  const from = join(root, rel);
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const src = join(dir, entry);
      const relPath = src.slice(root.length + 1);
      const target = join(dest, relPath);
      if (statSync(src).isDirectory()) { walk(src); continue; }
      if (existsSync(target)) {
        conflicts += 1;
        const alt = target.replace(/\.([a-z]+)$/, '.robotest-qa-agents.$1');
        if (!dryRun) copyFileSync(src, alt);
        console.log(`conflict  ${relPath} -> ${basename(alt)}`);
        continue;
      }
      if (!dryRun) { mkdirSync(dirname(target), { recursive: true }); copyFileSync(src, target); }
      copied += 1;
    }
  };
  walk(from);
}

for (const t of trees) copyTree(t);
// The starter audit needs two things a fresh repo does not have: a mutations file, and something
// to mutate. Both ship in qa/ and are only written when the target has no qa/mutations.json of
// its own, so a mutations file already pointed at real code is never disturbed.
if (withHarness && !existsSync(join(dest, 'qa/mutations.json'))) copyTree('qa');
for (const f of files) {
  const target = join(dest, f);
  if (existsSync(target)) {
    conflicts += 1;
    if (!dryRun) copyFileSync(join(root, f), join(dest, f.replace(/\.([a-z]+)$/, '.robotest-qa-agents.$1')));
    console.log(`conflict  ${f} -> ${f.replace(/\.([a-z]+)$/, '.robotest-qa-agents.$1')}`);
    continue;
  }
  if (!dryRun) copyFileSync(join(root, f), target);
  copied += 1;
}

if (fwArg) {
  // Keep only the framework specialists (and their skills) the target stack needs.
  const cfgPath = join(dest, 'qa.config.json');
  if (existsSync(cfgPath) && !dryRun) {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    cfg.frameworks = fwArg;
    writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
  }
  const keep = new Set(fwArg);
  for (const fw of ['playwright', 'selenium', 'cypress', 'appium', 'api']) {
    if (keep.has(fw)) continue;
    for (const p of [join(dest, `.claude/agents/qa-${fw}.md`), join(dest, `.codex/agents/qa-${fw}.toml`),
                     join(dest, `.cursor/agents/qa-${fw}.md`), join(dest, `.agents/agents/qa-${fw}.md`),
                     join(dest, `.opencode/agents/qa-${fw}.md`)]) if (existsSync(p) && !dryRun) rmSync(p);
    for (const p of [join(dest, `.claude/skills/${fw}`), join(dest, `.agents/skills/${fw}`)]) if (existsSync(p) && !dryRun) rmSync(p, { recursive: true });
  }
}

console.log(`\n${dryRun ? 'would copy' : 'copied'} ${copied} files into ${dest}${conflicts ? `, ${conflicts} conflicts kept both versions` : ''}${fwArg ? `, frameworks: ${fwArg.join(', ')}` : ''}`);
console.log('next, from inside that repo: run the audit once on the starter that came with the install. It needs no edits.');
console.log('  node harness/cli.mjs audit --cwd qa/sample --suite "node --test cart.test.mjs" --mutations qa/mutations.json --min 0');
console.log('then put one real mutation from your own code in qa/mutations.json and run it against your suite');
console.log('  node harness/cli.mjs audit --cwd . --suite "<your suite>" --mutations qa/mutations.json');
