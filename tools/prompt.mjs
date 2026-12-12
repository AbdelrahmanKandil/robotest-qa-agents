#!/usr/bin/env node
// The one-line install prompt.
//
// It is generated, not written by hand, so the repo URL, the config keys and the audit
// command cannot drift away from the code. One line, no numbered steps: paste it into any
// coding agent, in the repository you want tested, and it does the wiring.
//
//   npm run prompt      rewrite content/_install-prompt.txt and the block in README.md

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const cfg = JSON.parse(readFileSync(join(root, 'qa.config.json'), 'utf8'));

const gitRemote = () => {
  try {
    const url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' }).trim();
    const m = url.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
    return m ? { owner: m[1], name: m[2] } : null;
  } catch {
    return null;
  }
};
const remote = gitRemote();
// A placeholder for a tree whose owner is genuinely unknown (a fork, a fresh clone). This
// repository sets repository.owner, so nothing it generates carries the placeholder.
const owner = cfg.repository?.owner || remote?.owner || '<owner>';
const name = cfg.repository?.name || remote?.name || 'robotest-qa-agents';
const repoUrl = `https://github.com/${owner}/${name}`;

// One sentence per job, joined with semicolons: an agent can follow it and a person can read it.
const parts = [
  `Install robotest-qa-agents (${repoUrl}) into this repo and wire it up.`,
  'Clone it to a temp dir, run `node tools/install.mjs --to .` from there, then set `frameworks` in qa.config.json to the test stacks this project actually uses.',
  'Run `node tools/build.mjs` and `node tools/verify.mjs` and fix what they report; prove the harness works with `node harness/cli.mjs audit --cwd qa/sample --suite "node --test cart.test.mjs" --mutations qa/mutations.json --min 0`, then replace the starter entries in qa/mutations.json with one real mutation from this project\'s own code and run `node harness/cli.mjs audit --cwd . --suite "<my test command>" --mutations qa/mutations.json`.',
  'Report the trust score as caught/applied, which mutations survived and the file each one touches, the first test you would rewrite and why, and anything that made the install awkward.',
  'Do not touch product code, do not commit, and ask before adding framework specialists beyond the ones you detected.',
].join(' ');

const line = parts.replace(/\s+/g, ' ').trim();
writeFileSync(join(root, 'content', '_install-prompt.txt'), `${line}\n`);

const block = `<!-- prompt:start -->
\`\`\`text
${line}
\`\`\`
<!-- prompt:end -->`;
const readmePath = join(root, 'README.md');
const readme = readFileSync(readmePath, 'utf8');
if (/<!-- prompt:start -->[\s\S]*?<!-- prompt:end -->/.test(readme)) {
  writeFileSync(readmePath, readme.replace(/<!-- prompt:start -->[\s\S]*?<!-- prompt:end -->/, block));
} else if (existsSync(readmePath)) {
  console.log('prompt: README has no prompt markers yet; wrote content/_install-prompt.txt only');
}

const words = line.split(/\s+/).length;
console.log(`prompt: one line, ${words} words, ${line.length} chars, repo ${owner}/${name}`);
if (owner === '<owner>') console.log('prompt: owner unset, so the URL carries <owner>. Set repository.owner in qa.config.json (or add a git origin) and run npm run prompt again.');
