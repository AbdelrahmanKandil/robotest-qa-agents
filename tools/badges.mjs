#!/usr/bin/env node
// One place for the README badges. Owner and repo come from qa.config.json's `repo` block, or
// from the git origin remote once one exists, so nobody edits five URLs by hand and the badges
// cannot point at somebody else's repository.
//
//   node tools/badges.mjs           rewrite the badge block in README.md
//   node tools/badges.mjs --check   fail if README disagrees with what the tree resolves to
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { isEntry, repoRoot } from './lib.mjs';

const START = '<!-- badges:start -->';
const END = '<!-- badges:end -->';

export function resolveRepo(root, config) {
  const repo = config.repository ?? {};
  let owner = (repo.owner ?? '').trim();
  let name = (repo.name ?? config.name ?? '').trim();
  if (!owner) {
    try {
      const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      const m = /github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url);
      if (m) { owner = m[1]; name = repo.name || m[2]; }
    } catch { /* no remote yet: that is the normal state before the first push */ }
  }
  return { owner, name };
}

export function badgeBlock(root, config) {
  const { owner, name } = resolveRepo(root, config);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const nodeFloor = (/(\d+)/.exec(pkg.engines?.node ?? '') ?? [])[1] ?? '20';
  const deps = Object.keys(pkg.dependencies ?? {}).length + Object.keys(pkg.optionalDependencies ?? {}).length;
  const licence = pkg.license ?? 'MIT';
  const items = [];
  const notes = [];
  if (owner) {
    const url = `https://github.com/${owner}/${name}/actions/workflows/ci.yml`;
    items.push(`[![ci](${url}/badge.svg)](${url})`);
  } else {
    notes.push('no owner yet: set repository.owner in qa.config.json (or add a git origin remote) and run npm run badges');
  }
  items.push(`[![licence: ${licence}](https://img.shields.io/badge/licence-${licence}-blue.svg)](LICENSE)`);
  items.push(`[![node: ${nodeFloor}+](https://img.shields.io/badge/node-${nodeFloor}%2B-brightgreen.svg)](package.json)`);
  items.push(`[![dependencies: ${deps}](https://img.shields.io/badge/dependencies-${deps}-brightgreen.svg)](package.json)`);
  return { block: `${START}\n${items.join(' ')}\n${END}`, owner, name, notes, licence, nodeFloor, deps };
}

// A badge is a link the user cannot easily check by eye, so check it here: https only, a host
// we meant, no whitespace, and a workflow that exists in the tree.
export function badgeProblems(root, block) {
  const problems = [];
  for (const m of block.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    const url = m[1];
    if (!url.startsWith('https://')) problems.push(`badge url is not https: ${url}`);
    const host = url.slice(8).split('/')[0];
    if (!['github.com', 'img.shields.io'].includes(host)) problems.push(`badge host not allowed: ${host}`);
  }
  if (block.includes('github.com')) {
    const wf = /github\.com\/[^/]+\/[^/]+\/actions\/workflows\/([^/]+)\/badge\.svg/.exec(block);
    if (!wf) problems.push('ci badge is not in the owner/repo/actions/workflows/<file>/badge.svg shape');
    else if (!existsSync(join(root, '.github/workflows', wf[1]))) problems.push(`ci badge points at .github/workflows/${wf[1]}, which does not exist`);
  }
  if (/\{\{|\bOWNER\b|\bTODO\b/.test(block)) problems.push('badge block still holds a placeholder');
  return problems;
}

export function syncBadges(root, config, { check = false } = {}) {
  const { block, owner, name, notes, licence, nodeFloor, deps } = badgeBlock(root, config);
  const readmePath = join(root, 'README.md');
  const readme = readFileSync(readmePath, 'utf8');
  const problems = badgeProblems(root, block);
  let next;
  if (readme.includes(START) && readme.includes(END)) {
    next = readme.replace(new RegExp(`${START}[\\s\\S]*?${END}`), block);
  } else {
    const lines = readme.split('\n');
    const h1 = lines.findIndex((l) => l.startsWith('# '));
    // replace the blank line under the title when there is one, so the block does not add one
    lines.splice(h1 + 1, lines[h1 + 1] === '' ? 1 : 0, '', block);
    next = lines.join('\n');
  }
  if (check) {
    if (next !== readme) problems.push('README badges are stale. Run: npm run badges');
  } else if (next !== readme) {
    writeFileSync(readmePath, next);
  }
  return { block, owner, name, notes, problems, licence, nodeFloor, deps, changed: next !== readme };
}

if (isEntry(import.meta.url)) {
  const root = repoRoot(import.meta.url);
  const config = JSON.parse(readFileSync(join(root, 'qa.config.json'), 'utf8'));
  const check = process.argv.includes('--check');
  const r = syncBadges(root, config, { check });
  for (const n of r.notes) console.log(`badges: ${n}`);
  if (r.problems.length) { for (const p of r.problems) console.error(`badges: ${p}`); process.exit(1); }
  console.log(`badges ok: ${r.owner ? `${r.owner}/${r.name}` : 'owner unset'}, licence ${r.licence}, node ${r.nodeFloor}+, ${r.deps} dependencies`);
}
