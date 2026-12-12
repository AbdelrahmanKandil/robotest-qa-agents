import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scan } from '../harness/lib/security.mjs';
import { runChecks } from '../harness/lib/score.mjs';

const runner = { command: 'x', exitCode: 0, stdout: '', stderr: '', durationMs: 1, timedOut: false };

test('a kind with no scanner is a gap, not a pass', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-sec-'));
  const res = await scan({ cwd: dir, kinds: ['secrets', 'container'] });
  assert.deepEqual(res.gaps, ['secrets', 'container']);
  assert.deepEqual(res.covered, []);
  assert.match(res.results[0].reason, /no scanner installed/);
});

test('an installed scanner runs and its findings are counted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-sec2-'));
  const bin = join(dir, 'bin');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(bin);
  const stub = join(bin, 'semgrep');
  writeFileSync(stub, '#!/bin/sh\necho \'{"results":[{"check_id":"x"},{"check_id":"y"}]}\'\nexit 1\n');
  chmodSync(stub, 0o755);
  const old = process.env.PATH;
  process.env.PATH = `${bin}:${old}`;
  try {
    const res = await scan({ cwd: dir, kinds: ['static'] });
    assert.deepEqual(res.covered, ['static']);
    assert.equal(res.results[0].findings, 2);
    assert.equal(res.results[0].status, 'ran');
  } finally { process.env.PATH = old; }
});

test('a scanner that crashes is an error, not a clean run', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-sec3-'));
  const bin = join(dir, 'bin');
  const { mkdirSync } = await import('node:fs');
  mkdirSync(bin);
  const stub = join(bin, 'trivy');
  writeFileSync(stub, '#!/bin/sh\necho "boom" >&2\nexit 3\n');
  chmodSync(stub, 0o755);
  const old = process.env.PATH;
  process.env.PATH = `${bin}:${old}`;
  try {
    const res = await scan({ cwd: dir, kinds: ['container'] });
    assert.equal(res.results[0].status, 'error');
    assert.deepEqual(res.gaps, ['container']);
  } finally { process.env.PATH = old; }
});

test('the security-scan check fails on gaps unless the task allows them', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-sec4-'));
  const strict = await runChecks({ checks: [{ id: 'sec', type: 'security-scan', kinds: ['secrets'] }] },
    { cwd: dir, runnerResult: runner, verdict: { status: 'done' }, timeoutMs: 5000 });
  assert.equal(strict.checks[0].status, 'fail');
  assert.match(strict.checks[0].detail, /gaps: secrets/);
  assert.ok(strict.findings.some((f) => f.title.includes('not run')), 'a gap must appear as a finding');

  const allowed = await runChecks({ checks: [{ id: 'sec', type: 'security-scan', kinds: ['secrets'], allowMissing: true }] },
    { cwd: dir, runnerResult: runner, verdict: { status: 'done' }, timeoutMs: 5000 });
  assert.equal(allowed.checks[0].status, 'pass');
});
