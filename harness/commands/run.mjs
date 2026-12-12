import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getRunner } from '../runners/index.mjs';
import { extractVerdict } from '../lib/verdict.mjs';
import { runChecks, decide } from '../lib/score.mjs';
import { writeReport } from '../lib/report.mjs';
import { writeRunIndex } from '../lib/results.mjs';

export async function runCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (!a.task) { console.error('run needs --task'); return 2; }
  const task = JSON.parse(readFileSync(resolve(a.task), 'utf8'));
  const tool = a.tool ?? 'stub';
  const timeoutMs = Number(a.timeout ?? 900) * 1000;
  const outDir = resolve(a.out ?? join(root, '.qa', `${task.id}-${new Date().toISOString().replace(/[:.]/g, '-')}`));
  const prompt = [task.prompt.trim(), '', 'Work in this repository. When you are done, end your turn with exactly one fenced json block:',
    '{"agent":"' + (task.agent ?? 'qa-orchestrator') + '","status":"done|blocked|failed","summary":"...","findings":[],"artifacts":[],"next":"none"}'].join('\n');
  if (a['dry-run']) { console.log(prompt); return 0; }

  const startedAt = new Date().toISOString();
  let runnerResult;
  try { runnerResult = await getRunner(tool)(prompt, { cwd, timeoutMs, stub: a.stub && resolve(a.stub) }); }
  catch (err) { runnerResult = { command: tool, cwd, exitCode: null, stdout: '', stderr: String(err), durationMs: 0, timedOut: false, spawnError: String(err) }; }

  const verdict = extractVerdict(runnerResult.stdout) ?? extractVerdict(runnerResult.stderr);
  const scored = await runChecks(task, { cwd, runnerResult, verdict, timeoutMs });
  const result = {
    task: task.id, title: task.title ?? task.id, tool, startedAt,
    verdict: decide({ runnerResult, verdict, checks: scored.checks }),
    trust: scored.trust, score: scored.score, checks: scored.checks, findings: scored.findings, verdictBlock: verdict,
    runner: { command: runnerResult.command, exitCode: runnerResult.exitCode, durationMs: runnerResult.durationMs, timedOut: runnerResult.timedOut, stdout: runnerResult.stdout.slice(-8000), stderr: runnerResult.stderr.slice(-8000) },
  };
  // One file per test, so a result can be opened, diffed and attached on its own.
  const ev = existsSync(join(outDir, 'evidence.json')) ? JSON.parse(readFileSync(join(outDir, 'evidence.json'), 'utf8')) : {};
  result.index = writeRunIndex(outDir, {
    task: result.task, verdict: result.verdict, trust: result.trust,
    tests: result.checks.map((c) => ({
      id: c.id, title: c.id, verdict: c.status === 'pass' ? 'PASS' : 'FAIL',
      evidence: ev.tests?.[c.id] ?? { screenshot: null, video: null, trace: null, missing: [{ kind: 'screenshot', reason: 'not-collected' }] },
      assertion: c.detail ? { what: c.detail, why_right: null, oracle: null } : null,
      timing: null, versions: { prompt: null, model: null, case: null },
    })),
  });
  const paths = writeReport(outDir, result);
  for (const c of result.checks) console.log(`${c.status === 'pass' ? 'pass' : 'FAIL'}  ${c.id}  ${c.detail}`);
  console.log(`\n${result.verdict}  score ${result.score}  trust ${result.trust == null ? 'n/a' : result.trust}`);
  console.log(`report: ${paths.markdown}`);
  console.log(`per-test results: ${join(outDir, 'index.json')} (${result.index.tests.length} files under tests/)`);
  return result.verdict === 'PASS' ? 0 : result.verdict === 'BLOCKED' ? 2 : 1;
}
