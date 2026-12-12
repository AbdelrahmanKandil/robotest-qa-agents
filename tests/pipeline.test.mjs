import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addReview, addHeal, listReviews, approvedFor } from '../harness/lib/ledger.mjs';
import { sync, status } from '../harness/lib/story.mjs';
import { check as integrationCheck } from '../harness/lib/integrations.mjs';
import { trackers } from '../harness/lib/trackers/index.mjs';
import { installGitHooks } from '../harness/lib/hooks.mjs';
import { runChecks, decide } from '../harness/lib/score.mjs';

const require = createRequire(import.meta.url);
const tmp = (prefix) => mkdtempSync(join(tmpdir(), prefix));

test('a review is recorded with the content hash and invalidated by an edit', () => {
  const dir = tmp('qa-ledger-');
  writeFileSync(join(dir, 'cases.json'), '{"cases":[]}');
  const rec = addReview(dir, { kind: 'artifact', artifact: 'cases.json', verdict: 'approved', summary: 'ok', by: 'qa-reviewer' });
  assert.equal(rec.sha.length, 16);
  assert.equal(approvedFor(dir, 'cases.json'), true);
  assert.equal(listReviews(dir).length, 1);
  writeFileSync(join(dir, 'cases.json'), '{"cases":[{"id":"T1"}]}');
  assert.equal(approvedFor(dir, 'cases.json'), false, 'an edit must invalidate the review');
});

test('the ledger is append-only and filterable', () => {
  const dir = tmp('qa-ledger2-');
  addReview(dir, { kind: 'heal', artifact: 'a.ts', verdict: 'noted', summary: 'selector moved', by: 'qa-healer' });
  addReview(dir, { kind: 'artifact', artifact: 'b.json', verdict: 'changes-requested', summary: 'no oracle', by: 'qa-reviewer' });
  assert.equal(listReviews(dir).length, 2);
  assert.equal(listReviews(dir, { kind: 'heal' }).length, 1);
  assert.equal(listReviews(dir, { artifact: 'b.json' })[0].verdict, 'changes-requested');
});

test('story sync records a hash and status reports a move', () => {
  const dir = tmp('qa-story-');
  mkdirSync(join(dir, 'artifacts'));
  writeFileSync(join(dir, 'story.md'), 'AC1 something');
  writeFileSync(join(dir, 'artifacts/cases.json'), '{"cases":[]}');
  const first = sync({ cwd: dir, story: 'story.md', artifacts: 'artifacts' });
  assert.equal(first.storyChanged, true);
  assert.equal(status({ cwd: dir, artifacts: 'artifacts' }).stale, false);
  writeFileSync(join(dir, 'story.md'), 'AC1 something else');
  const st = status({ cwd: dir, artifacts: 'artifacts' });
  assert.equal(st.stale, true);
  assert.match(st.reason, /changed/);
});

test('review-recorded and story-current are real checks', async () => {
  const dir = tmp('qa-checks-');
  mkdirSync(join(dir, 'artifacts'));
  writeFileSync(join(dir, 'story.md'), 'AC1');
  writeFileSync(join(dir, 'artifacts/cases.json'), '{}');
  sync({ cwd: dir, story: 'story.md', artifacts: 'artifacts' });
  const runner = { command: 'x', exitCode: 0, stdout: '', stderr: '', durationMs: 1, timedOut: false };
  const task = {
    checks: [
      { id: 'story', type: 'story-current', artifacts: 'artifacts' },
      { id: 'review', type: 'review-recorded', artifact: 'artifacts/cases.json' },
    ],
  };
  const before = await runChecks(task, { cwd: dir, runnerResult: runner, verdict: { status: 'done' }, timeoutMs: 5000 });
  assert.deepEqual(before.checks.map((c) => c.status), ['pass', 'fail']);
  addReview(dir, { kind: 'artifact', artifact: 'artifacts/cases.json', verdict: 'approved', summary: 'ok', by: 'qa-reviewer' });
  const after = await runChecks(task, { cwd: dir, runnerResult: runner, verdict: { status: 'done' }, timeoutMs: 5000 });
  assert.deepEqual(after.checks.map((c) => c.status), ['pass', 'pass']);
});

test('integrations report what is configured and what is missing', () => {
  const rows = integrationCheck({ integrations: { tracker: { provider: 'jira' }, chat: { provider: 'slack' } } }, {});
  const jira = rows.find((r) => r.role === 'tracker');
  assert.equal(jira.provider, 'jira');
  assert.match(jira.status, /needs credentials/);
  assert.ok(jira.missing.includes('JIRA_API_TOKEN'));
  assert.equal(rows.find((r) => r.role === 'git').status, 'not configured');
});

test('every tracker builds a payload from the same inputs', () => {
  const cases = [{ id: 'T-1', ac: 'AC1', given: 'g', when: 'w', then: 't', oracle: 'o' }];
  const report = { task: 'bookstore', verdict: 'PASS', checks: [{ id: 'T-1', status: 'pass', detail: 'ok' }] };
  for (const [id, t] of Object.entries(trackers)) {
    const plan = t.buildPlan({ story: 'PROJ-42', cases });
    const result = t.buildResult({ story: 'PROJ-42', run: 'r1', report });
    assert.equal(plan.length, 1, `${id} plan`);
    assert.ok(JSON.stringify(plan).includes('T-1'), `${id} keeps the trace id`);
    assert.ok(result && typeof result === 'object', `${id} result`);
    assert.equal(t.proven, false, `${id} must not claim it was exercised`);
  }
});

test('hooks install writes executable git hooks and sets hooksPath', () => {
  const dir = tmp('qa-hooks-');
  const { execFileSync } = require('node:child_process');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const res = installGitHooks(dir);
  assert.deepEqual(res.written.sort(), ['.githooks/pre-commit', '.githooks/pre-push']);
  assert.ok(statSync(join(dir, '.githooks/pre-commit')).mode & 0o111, 'pre-commit must be executable');
  assert.ok(existsSync(join(dir, '.githooks/pre-push')));
  const path = execFileSync('git', ['config', '--local', 'core.hooksPath'], { cwd: dir, encoding: 'utf8' }).trim();
  assert.equal(path, '.githooks');
});

test('a third heal on the same fingerprint needs a changed assumption', () => {
  const dir = tmp('qa-heal-');
  writeFileSync(join(dir, 't.spec.ts'), 'x');
  const base = { artifact: 't.spec.ts', fingerprint: 'fp-1', summary: 'selector moved', by: 'qa-healer' };
  addReview(dir, { kind: 'heal', artifact: base.artifact, verdict: 'noted', summary: base.summary, by: 'qa-healer', extra: { fingerprint: 'fp-1', assumption: 'the id changed' } });
  addReview(dir, { kind: 'heal', artifact: base.artifact, verdict: 'noted', summary: base.summary, by: 'qa-healer', extra: { fingerprint: 'fp-1', assumption: 'the id changed' } });
  assert.throws(() => addHeal(dir, { ...base, assumption: 'the id changed' }), /reflection required/);
  const ok = addHeal(dir, { ...base, assumption: 'the page re-renders, so wait for the row' });
  assert.equal(ok.kind, 'heal');
});

test('a review names its reviewer, and the author cannot approve their own artifact', () => {
  const dir = tmp('qa-selfapprove-');
  writeFileSync(join(dir, 'cases.json'), '{"cases":[]}');
  assert.throws(() => addReview(dir, { kind: 'artifact', artifact: 'cases.json', verdict: 'approved', summary: 'ok' }), /needs --by/);
  assert.throws(() => addReview(dir, { kind: 'artifact', artifact: 'cases.json', verdict: 'approved', summary: 'ok', by: 'qa-automation', author: 'qa-automation' }), /cannot approve it/);
  addReview(dir, { kind: 'artifact', artifact: 'cases.json', verdict: 'approved', summary: 'ok', by: 'qa-automation' });
  assert.equal(approvedFor(dir, 'cases.json', 'artifact', { notBy: 'qa-automation' }), false, 'the author\'s own approval does not count');
  addReview(dir, { kind: 'artifact', artifact: 'cases.json', verdict: 'approved', summary: 'ok', by: 'qa-reviewer' });
  assert.equal(approvedFor(dir, 'cases.json', 'artifact', { notBy: 'qa-automation' }), true, 'a second agent can approve it');
});

test('FLAKY is never a pass', async () => {
  const dir = tmp('qa-flaky-');
  const task = { checks: [{ id: 'stability', type: 'stability', cmd: "sh -c 'n=$(cat c 2>/dev/null || echo 0); echo $((n+1)) > c; test $((n % 2)) -eq 0'", runs: 3 }] };
  const scored = await runChecks(task, { cwd: dir, runnerResult: { command: 'x', exitCode: 0, stdout: '', stderr: '', durationMs: 1, timedOut: false }, verdict: { status: 'done' }, timeoutMs: 5000 });
  const v = decide({ runnerResult: { command: 'x', exitCode: 0, stdout: '', stderr: '', durationMs: 1, timedOut: false }, verdict: { status: 'done' }, checks: scored.checks });
  assert.equal(v, 'FLAKY');
  assert.ok(scored.findings.some((f) => f.kind === 'flake'));
});

test('a case that assumes something without a decision record fails the story check', async () => {
  const { openStory, recordDecision, checkStory, link } = await import('../harness/lib/storyfolder.mjs');
  const dir = tmp('qa-story-folder-');
  openStory({ cwd: dir, key: 'P-1' });
  const { writeFileSync, mkdirSync } = await import('node:fs');
  mkdirSync(join(dir, '.qa/stories/P-1'), { recursive: true });
  writeFileSync(join(dir, '.qa/stories/P-1/story.json'), '{}');
  writeFileSync(join(dir, '.qa/stories/P-1/story.md'), '# P-1');
  writeFileSync(join(dir, '.qa/stories/P-1/acceptance.md'), 'AC1');
  writeFileSync(join(dir, '.qa/stories/P-1/plan.md'), 'plan');
  writeFileSync(join(dir, '.qa/stories/P-1/cases.json'), JSON.stringify({ cases: [{ id: 'T-1', assumes: ['tax rate is 8%'] }] }));
  const before = checkStory({ cwd: dir, key: 'P-1' });
  assert.ok(before.problems.some((p) => p.includes('no decision record')));
  recordDecision({ cwd: dir, key: 'P-1', who: 'Abdelrahman', said: 'tax rate is 8%' });
  const after = checkStory({ cwd: dir, key: 'P-1' });
  assert.equal(after.problems.filter((p) => p.includes('decision')).length, 0);
  link({ cwd: dir, key: 'P-1', kind: 'test', path: 'nope.ts' });
  assert.ok(checkStory({ cwd: dir, key: 'P-1' }).problems.some((p) => p.includes('does not exist')));
});
