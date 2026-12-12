import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter, read } from '../tools/lib.mjs';

const root = new URL('..', import.meta.url).pathname;
const agents = readdirSync(join(root, 'src/agents')).filter((f) => f.endsWith('.md'));
const names = agents.map((f) => parseFrontmatter(read(join(root, 'src/agents', f)), f).data.name);

test('generated files are in sync with src', () => {
  const out = execFileSync('node', ['tools/build.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /in sync/);
});

test('every target gets every agent', () => {
  for (const dir of ['.claude/agents', '.codex/agents', '.cursor/agents', '.agents/agents', '.opencode/agents']) {
    for (const n of names) {
      const ext = dir.includes('codex') ? 'toml' : 'md';
      assert.ok(existsSync(join(root, dir, `${n}.${ext}`)), `${dir}/${n}.${ext} missing`);
    }
  }
});

test('the prompt body is identical in every target', () => {
  for (const n of names) {
    const bodies = ['.claude/agents', '.cursor/agents', '.agents/agents', '.opencode/agents'].map(
      (d) => parseFrontmatter(read(join(root, d, `${n}.md`)), n).body.trim(),
    );
    assert.equal(new Set(bodies).size, 1, `${n} drifted between targets`);
  }
});

test('schema check passes for all five targets', () => {
  const out = execFileSync('node', ['tools/verify.mjs', '--no-cli'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /0 failed/);
});

test('AGENTS.md lists every agent and skill', () => {
  const md = read(join(root, 'AGENTS.md'));
  for (const n of names) assert.ok(md.includes('`' + n + '`'), `AGENTS.md missing ${n}`);
  for (const s of readdirSync(join(root, 'src/skills'))) assert.ok(md.includes('`' + s + '`'), `AGENTS.md missing skill ${s}`);
});

// A spelled-out number is the one that drifts, because nothing derives it. The landing page said
// "five steps" beside a sidebar of seven, and "the five commands" was true of nothing. The check
// reads the phrasings that claim a whole list, so it has to fail on a stale one.
test('a stated count that disagrees with the tree is caught', async () => {
  const { checkStatedNumbers } = await import('../tools/claims.mjs');
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'rqa-claims-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'harness/commands'), { recursive: true });
  mkdirSync(join(dir, 'src/agents'), { recursive: true });
  mkdirSync(join(dir, 'src/skills'), { recursive: true });
  mkdirSync(join(dir, 'content'), { recursive: true });
  for (const name of ['audit', 'run', 'review']) writeFileSync(join(dir, 'harness/commands', `${name}.mjs`), 'export {};\n');
  writeFileSync(join(dir, 'qa.config.json'), JSON.stringify({ targets: ['claude', 'codex'] }));
  writeFileSync(join(dir, 'README.md'), 'Then read the five commands, and the two CLIs behind them.\n');

  const stale = checkStatedNumbers(dir, { targets: ['claude', 'codex'] });
  assert.match(stale.problems.join('\n'), /says "the five commands", but there are 3 command groups/);
  assert.doesNotMatch(stale.problems.join('\n'), /two CLIs/, 'a correct count is not reported');

  writeFileSync(join(dir, 'README.md'), 'Then read the three commands. Two commands work without a model.\n');
  const fixed = checkStatedNumbers(dir, { targets: ['claude', 'codex'] });
  assert.deepEqual(fixed.problems, [], 'a subset count ("two commands work without a model") is left alone');
});

// The reserved-name list is the one thing that keeps this repo from accidentally borrowing the
// vocabulary of the framework it was built after. It has to fail on a hit, in prose and in a
// file name.
test('a reserved name is caught in prose and in a path', async () => {
  const { checkReservedNames } = await import('../tools/check-names.mjs');
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'rqa-names-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'content'), { recursive: true });
  writeFileSync(join(dir, 'content', 'ok.md'), 'A QA squad with a mutation audit.\n');
  assert.deepEqual(checkReservedNames(dir).problems, [], 'clean prose passes');

  // The fixture words are assembled at run time: the list this test proves is working would
  // otherwise match this file and fail the repo it is testing.
  const skill = ['workflow', 'profiles'].join('-');
  const product = ['speck', 'it'].join('');
  writeFileSync(join(dir, 'content', 'bad.md'), `The ${skill} are selected per task.\n`);
  assert.match(checkReservedNames(dir).problems.join('\n'), new RegExp(`bad\\.md:1: uses "${skill}"`));

  rmSync(join(dir, 'content', 'bad.md'));
  mkdirSync(join(dir, product), { recursive: true });
  writeFileSync(join(dir, product, 'notes.md'), 'nothing here\n');
  assert.match(checkReservedNames(dir).problems.join('\n'), new RegExp(`the path itself uses "${product}"`));
});
