import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runEval, verdictOf } from '../lib/eval.mjs';
import { collect as collectEvidence, prune as pruneEvidence } from '../lib/evidence.mjs';

export async function evalCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (sub !== 'run') { console.error('eval needs run'); return 2; }
  const suite = JSON.parse(readFileSync(inputPath(a.suite), 'utf8'));
  const targetPath = a.target ?? suite.target;
  if (!targetPath) { console.error('eval needs --target or "target" in the suite file'); return 2; }
  const mod = await import(inputPath(targetPath));
  const target = mod.default ?? mod.call;
  const runs = Number(a.runs ?? 3);
  const clean = await runEval({ suite, target, runs });
  const degraded = a.degrade ? await runEval({ suite, target, runs, degrade: true }) : null;
  const out = { ...clean, sensitivity: degraded ? verdictOf(clean, degraded) : null, degraded_run: degraded };
  const dir = resolve(cwd, a.out ?? '.qa/eval'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `run-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(out, null, 2) + '\n');
  if (a.json) { console.log(JSON.stringify(out, null, 2)); return 0; }
  for (const c of out.cases) console.log(`${c.id.padEnd(14)} ${c.verdict.padEnd(9)} ${c.passed}/${c.runs}  ${c.ms_avg}ms  ${c.tokens_avg}tok`);
  console.log(`\nscore ${out.score}  model ${out.model}  prompt ${out.prompt_version}${out.flaky.length ? `  flaky: ${out.flaky.join(', ')}` : ''}`);
  if (out.sensitivity) console.log(`degraded prompt: ${out.sensitivity.delta} (${out.sensitivity.note})`);
  process.exit(out.score >= (suite.min ?? 0.9) && !out.flaky.length ? 0 : 1);
}

export async function evidenceCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (sub === 'collect') {
    const res = collectEvidence({ cwd, out: a.out ?? '.qa/evidence' });
    console.log(`${res.tests} test(s) indexed in ${res.dir}; ffmpeg ${res.index.recorder.ffmpeg ? 'present' : 'MISSING'}, display ${res.index.recorder.display ? 'present' : 'none (headless)'}`);
    for (const [id, e] of Object.entries(res.index.tests)) {
      const missing = e.missing.map((m) => `${m.kind}: ${m.reason}`).join(', ');
      console.log(`  ${id}  screenshot ${e.screenshot ?? 'MISSING'}  video ${e.video ?? 'MISSING'}${missing ? `  (${missing})` : ''}`);
    }
    return 0;
  }
  if (sub === 'prune') {
    const res = pruneEvidence({ cwd, out: a.out ?? '.qa/evidence', keepDays: Number(a['keep-days'] ?? 7), maxBytes: Number(a['max-mb'] ?? 500) * 1024 * 1024 });
    console.log(res.pruned.length ? `pruned ${res.pruned.length} run(s), freed ${(res.freed / 1048576).toFixed(1)} MB` : 'nothing to prune');
    return 0;
  }
  console.error('evidence needs collect or prune');
  return 2;
}
