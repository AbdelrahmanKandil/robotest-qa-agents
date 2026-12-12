import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { extractVerdict } from '../harness/lib/verdict.mjs';
import { runChecks, decide } from '../harness/lib/score.mjs';

const runner = (over = {}) => ({ command: 'x', exitCode: 0, stdout: '', stderr: '', durationMs: 1, timedOut: false, ...over });

test('the last fenced json block with an agent key wins', () => {
  const text = 'noise\n```json\n{"agent":"a","status":"failed"}\n```\nmore\n```json\n{"agent":"b","status":"done"}\n```\n';
  assert.equal(extractVerdict(text).status, 'done');
});

test('a json block without an agent key is ignored', () => {
  assert.equal(extractVerdict('```json\n{"status":"done"}\n```'), null);
});

test('prose cannot fake a verdict', () => {
  assert.equal(extractVerdict('All tests pass! Verdict: PASS'), null);
});

test('checks score by weight and required', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qa-score-'));
  writeFileSync(join(dir, 'a.txt'), 'x');
  const task = {
    checks: [
      { id: 'exists', type: 'file-exists', path: 'a.txt' },
      { id: 'missing', type: 'file-exists', path: 'nope.txt', required: false },
      { id: 'cmd', type: 'command', cmd: 'true', weight: 2 },
    ],
  };
  const scored = await runChecks(task, { cwd: dir, runnerResult: runner(), verdict: { status: 'done' }, timeoutMs: 5000 });
  assert.equal(scored.checks.filter((c) => c.status === 'pass').length, 2);
  assert.equal(scored.score, 0.75); // 3 of 4 weight
  // The failing check is optional: the run is not blocked, but it is not a clean PASS either.
  assert.equal(decide({ runnerResult: runner(), verdict: { status: 'done' }, checks: scored.checks }), 'PASS-WITH-WARNINGS');
});

test('a run the harness could not start is BLOCKED, not failed', () => {
  assert.equal(decide({ runnerResult: runner({ spawnError: 'no such tool' }), verdict: null, checks: [] }), 'BLOCKED');
  assert.equal(decide({ runnerResult: runner(), verdict: { status: 'blocked' }, checks: [] }), 'BLOCKED');
  assert.equal(decide({ runnerResult: runner(), verdict: null, checks: [] }), 'FAIL');
});
