import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export async function reportCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const dir = inputPath(a.run);
  const r = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
  if (a.json) { console.log(JSON.stringify(r, null, 2)); return r.verdict === 'PASS' ? 0 : 1; }
  console.log(`${r.verdict}  ${r.task}  tool=${r.tool}  suite_exit=${r.runner.exitCode}  trust=${r.trust ?? 'n/a'}`);
  for (const c of r.checks) if (c.status !== 'pass') console.log(`  FAIL ${c.id}: ${c.detail}`);
  console.log(`report: ${join(dir, 'report.md')}`);
  return r.verdict === 'PASS' ? 0 : 1;
}
