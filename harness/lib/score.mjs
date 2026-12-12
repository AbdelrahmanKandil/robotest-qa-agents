import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { exec } from './exec.mjs';
import { runAudit } from './audit.mjs';
import { approvedFor } from './ledger.mjs';
import { status as storyStatus } from './story.mjs';
import { scan } from './security.mjs';
import { checkStory } from './storyfolder.mjs';
import { findRoot } from './root.mjs';

// Checks are the contract between the task file and the harness. Each one is a fact that
// can be observed without reading the agent's prose.
export async function runChecks(task, { cwd, runnerResult, verdict, timeoutMs }) {
  const checks = [];
  const findings = [...(verdict?.findings ?? [])];
  let trust = null;

  for (const c of task.checks ?? []) {
    const base = { id: c.id, weight: c.weight ?? 1, required: c.required !== false };
    const push = (status, detail) => checks.push({ ...base, status, detail });

    if (c.type === 'file-exists') {
      push(existsSync(join(cwd, c.path)) ? 'pass' : 'fail', c.path);
    } else if (c.type === 'file-absent') {
      push(existsSync(join(cwd, c.path)) ? 'fail' : 'pass', c.path);
    } else if (c.type === 'output-contains') {
      const hay = c.in === 'stderr' ? runnerResult.stderr : runnerResult.stdout;
      push(hay.includes(c.value) ? 'pass' : 'fail', `stdout contains ${JSON.stringify(c.value)}`);
    } else if (c.type === 'verdict-status') {
      push(verdict?.status === c.value ? 'pass' : 'fail', `agent status ${verdict?.status ?? 'missing'}`);
    } else if (c.type === 'command') {
      const run = await exec(c.cmd, { cwd, timeoutMs });
      const want = c.expectExit ?? 0;
      const good = run.exitCode === want;
      push(good ? 'pass' : 'fail', `\`${c.cmd}\` exit ${run.exitCode}, expected ${want}`);
      if (!good) findings.push({ id: `C-${c.id}`, severity: 'high', kind: 'product-bug', title: `command failed: ${c.cmd}`, evidence: (run.stdout + run.stderr).trim().split('\n').slice(-5).join(' | ') });
    } else if (c.type === 'trust-score') {
      const audit = await runAudit({ cwd, suite: c.suite, mutations: resolve(cwd, c.mutations), timeoutMs });
      trust = audit.trust;
      const min = c.min ?? 0.9;
      const survivors = audit.results.filter((r) => r.status === 'survived').map((r) => r.id);
      push(audit.trust >= min ? 'pass' : 'fail', `trust ${audit.trust.toFixed(2)} (${audit.caught}/${audit.total}), need ${min}${survivors.length ? `; survived: ${survivors.join(', ')}` : ''}`);
      for (const s of survivors) findings.push({ id: `M-${s}`, severity: 'high', kind: 'test-bug', title: `mutation survived: ${s}`, evidence: 'the product was broken and the suite stayed green' });
      for (const e of audit.results.filter((r) => r.status === 'error')) findings.push({ id: `M-${e.id}`, severity: 'medium', kind: 'env', title: `mutation could not run: ${e.id}`, evidence: e.detail });
    } else if (c.type === 'review-recorded') {
      // The agent that ran the work cannot approve it: the ledger keeps the names.
      const ok = approvedFor(findRoot(cwd), c.artifact, c.kind ?? 'artifact', { notBy: verdict?.agent });
      push(ok ? 'pass' : 'fail', `approved review for ${c.artifact}`);
      if (!ok) findings.push({ id: `C-${c.id}`, severity: 'high', kind: 'risk', title: `no approved review for ${c.artifact}`, evidence: 'rqa review list shows no approved review matching the current content hash' });
    } else if (c.type === 'story-current') {
      const st = storyStatus({ cwd: findRoot(cwd), artifacts: c.artifacts });
      push(st.stale ? 'fail' : 'pass', st.reason);
    } else if (c.type === 'stability') {
      const runs = [];
      for (let i = 0; i < (c.runs ?? 3); i++) {
        const r = await exec(c.cmd, { cwd, timeoutMs });
        runs.push(r.exitCode);
      }
      const same = new Set(runs).size === 1;
      push(same ? 'pass' : 'fail', `exit codes across ${runs.length} runs: ${runs.join(', ')}${same ? '' : ' (flaky)'}`);
      if (!same) findings.push({ id: `C-${c.id}`, severity: 'high', kind: 'flake', title: `flaky: ${c.cmd}`, evidence: `exit codes ${runs.join(', ')} with the same input` });
      checks[checks.length - 1].flaky = !same;
    } else if (c.type === 'security-scan') {
      const res = await scan({ cwd, kinds: c.kinds, target: c.target, timeoutMs });
      const missing = c.allowMissing ? [] : res.gaps;
      const dirty = res.results.filter((r) => r.status === 'ran' && r.findings > 0);
      const ok = !missing.length && !dirty.length;
      push(ok ? 'pass' : 'fail', `ran ${res.covered.length}/${(c.kinds ?? res.results).length} kinds${res.gaps.length ? `; gaps: ${res.gaps.join(', ')}` : ''}${dirty.length ? `; findings in ${dirty.map((d) => d.kind).join(', ')}` : ''}`);
      for (const g of res.results.filter((r) => r.status !== 'ran')) {
        findings.push({ id: `S-${g.kind}`, severity: 'medium', kind: 'env', title: `security kind not run: ${g.kind}`, evidence: g.reason });
      }
    } else if (c.type === 'story-folder') {
      const res = checkStory({ cwd: findRoot(cwd), key: c.story });
      push(res.problems.length ? 'fail' : 'pass', res.problems.length ? res.problems.join('; ') : `${res.cases} cases, ${res.decisions} decisions, ${res.links} links`);
      for (const p of res.problems) findings.push({ id: `C-${c.id}`, severity: 'high', kind: 'risk', title: `story folder: ${p}`, evidence: res.dir });
    } else {
      push('fail', `unknown check type ${c.type}`);
    }
  }

  const total = checks.reduce((n, c) => n + c.weight, 0);
  const passed = checks.filter((c) => c.status === 'pass').reduce((n, c) => n + c.weight, 0);
  return { checks, findings, trust, score: total ? Number((passed / total).toFixed(2)) : 0 };
}

// The vocabulary, with hard rules:
//   BLOCKED      could not run (no credential, no runtime, timed out). Never counted as FAIL.
//   NEEDS-USER   a decision only a person can make.
//   FLAKY        passed only on a retry, or not reproducibly. Never a pass.
//   PASS-WITH-WARNINGS  every required check passed, an optional one did not.
export function decide({ runnerResult, verdict, checks }) {
  if (runnerResult.spawnError || runnerResult.timedOut) return 'BLOCKED';
  if (!verdict) return 'FAIL';
  if (verdict.status === 'blocked') return 'BLOCKED';
  if (verdict.status === 'needs-user') return 'NEEDS-USER';
  if (checks.some((c) => c.flaky)) return 'FLAKY';
  if (checks.some((c) => c.required && c.status !== 'pass')) return 'FAIL';
  if (checks.some((c) => c.status !== 'pass')) return 'PASS-WITH-WARNINGS';
  return 'PASS';
}
