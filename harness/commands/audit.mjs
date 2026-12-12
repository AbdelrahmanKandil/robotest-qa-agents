import { existsSync } from 'node:fs';
import { runAudit, trustVerdict } from '../lib/audit.mjs';

export async function auditCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  if (!a.suite || !a.mutations) { console.error('audit needs --suite and --mutations'); return 2; }
  const mutationsFile = inputPath(a.mutations);
  if (!existsSync(mutationsFile)) { console.error(`audit needs a mutations file: no such file ${mutationsFile}`); return 2; }
  const res = await runAudit({ cwd, suite: a.suite, mutations: mutationsFile, onProgress: (r) => process.stderr.write(`  ${r.status.padEnd(9)} ${r.id}\n`) });
  if (res.baselineRed) { console.error('the suite is already red before any mutation; fix it first'); return 2; }
  if (a.json) console.log(JSON.stringify({ label: a.label ?? null, suite: a.suite, ...res }, null, 2));
  else {
    const w = Math.max(...res.results.map((r) => r.id.length), 8);
    for (const r of res.results) console.log(`${r.id.padEnd(w)}  ${r.status === 'caught' ? 'caught  ' : r.status === 'survived' ? 'SURVIVED' : 'error   '}  ${r.detail}`);
    console.log(`\n${a.label ? a.label + ': ' : ''}trust ${res.trust.toFixed(2)} (${res.caught}/${res.total} caught, ${res.errors} error) - ${trustVerdict(res.trust)}`);
  }
  process.exit(res.trust >= Number(a.min ?? config.trustThreshold ?? 0.9) ? 0 : 1);
}
