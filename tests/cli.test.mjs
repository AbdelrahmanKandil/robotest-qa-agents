import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const cli = (args) => {
  try {
    return { code: 0, out: execFileSync('node', ['harness/cli.mjs', ...args], { cwd: root, encoding: 'utf8', timeout: 120000 }) };
  } catch (e) {
    return { code: e.status, out: (e.stdout ?? '') + (e.stderr ?? '') };
  }
};

test('a recorded run scores PASS end to end', () => {
  const out = mkdtempSync(join(tmpdir(), 'qa-run-'));
  const res = cli(['run', '--tool', 'stub', '--task', 'examples/tasks/bookstore-order.json', '--cwd', 'examples/bookstore-api', '--stub', 'examples/tasks/bookstore-order.transcript.txt', '--out', out]);
  assert.equal(res.code, 0, res.out);
  const report = JSON.parse(readFileSync(join(out, 'report.json'), 'utf8'));
  assert.equal(report.verdict, 'PASS');
  assert.equal(report.trust, 1);
  assert.ok(report.checks.every((c) => c.status === 'pass'));
});

test('a task whose suite fails scores FAIL and exits 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-task-'));
  const task = join(dir, 'broken.json');
  writeFileSync(task, JSON.stringify({ id: 'broken', prompt: 'x', checks: [{ id: 'suite', type: 'command', cmd: 'node -e "process.exit(1)"' }] }));
  const res = cli(['run', '--tool', 'stub', '--task', task, '--cwd', dir, '--stub', 'examples/tasks/bookstore-order.transcript.txt', '--out', join(dir, 'out')]);
  assert.equal(res.code, 1);
  assert.match(res.out, /FAIL/);
});

// The first minute of a clone: the demo scripts and the install's own next step. Both broke on a
// clean unzip because --mutations was resolved against --cwd, so the path doubled whenever the
// directory you ran from and the repo under test were different.
test('audit reads --mutations from the directory you run it in, not from --cwd', () => {
  const res = cli(['audit', '--cwd', 'examples/bookstore-api', '--suite', 'node --test tests/weak.test.mjs', '--mutations', 'examples/bookstore-api/mutations.json', '--min', '0', '--label', 'weak']);
  assert.equal(res.code, 0, res.out);
  assert.match(res.out, /weak: trust 0\.11 \(1\/9 caught/);
  assert.doesNotMatch(res.out, /ENOENT/);
});

test('a mutations file that is not there is one plain line and exit 2, not a stack trace', () => {
  const res = cli(['audit', '--cwd', 'examples/bookstore-api', '--suite', 'node --test tests/weak.test.mjs', '--mutations', 'nope/mutations.json']);
  assert.equal(res.code, 2);
  assert.match(res.out, /no such file .*nope\/mutations\.json/);
  assert.doesNotMatch(res.out, /^\s+at /m);
});

test('the install leaves a first command that runs with no edits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-install-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const install = execFileSync('node', ['tools/install.mjs', '--to', dir], { cwd: root, encoding: 'utf8' });
  assert.match(install, /audit --cwd qa\/sample/);
  assert.ok(existsSync(join(dir, 'qa/mutations.json')));
  const run = execFileSync('node', ['harness/cli.mjs', 'audit', '--cwd', 'qa/sample', '--suite', 'node --test cart.test.mjs', '--mutations', 'qa/mutations.json', '--min', '0'], { cwd: dir, encoding: 'utf8' });
  assert.match(run, /trust 1\.00 \(2\/2 caught/);
});
