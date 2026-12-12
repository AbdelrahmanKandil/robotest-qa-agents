import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { exec } from './exec.mjs';

const SKIP = new Set(['node_modules', '.git', '.qa', 'dist', 'coverage']);

// Mutation audit: break the product in a throwaway copy, run the suite, count what notices.
// A mutation that survives is a test gap, not a build error: the suite stayed green while
// the product was wrong, which is the whole point of the exercise.
export async function runAudit({ cwd, suite, mutations, timeoutMs = 300000, onProgress = () => {} }) {
  const spec = typeof mutations === 'string' ? JSON.parse(readFileSync(mutations, 'utf8')) : mutations;
  const list = spec.mutations ?? [];
  if (!list.length) throw new Error('no mutations in the file');

  const work = mkdtempSync(join(tmpdir(), 'qa-audit-'));
  const copy = join(work, 'repo');
  cpSync(cwd, copy, { recursive: true, filter: (src) => !SKIP.has(src.split('/').pop()) });

  // Baseline first: a suite that is already red makes every mutation look "caught".
  const base = await exec(suite, { cwd: copy, timeoutMs });
  const results = [];
  if (base.exitCode !== 0) {
    rmSync(work, { recursive: true, force: true });
    return { baseline: base.exitCode, results: [], caught: 0, total: list.length, errors: list.length, trust: 0, baselineRed: true };
  }

  for (const m of list) {
    const file = join(copy, m.file);
    if (!existsSync(file)) { results.push({ id: m.id, status: 'error', detail: `missing ${m.file}` }); onProgress(results.at(-1)); continue; }
    const original = readFileSync(file, 'utf8');
    if (!original.includes(m.find)) { results.push({ id: m.id, status: 'error', detail: 'find string not present' }); onProgress(results.at(-1)); continue; }
    writeFileSync(file, original.replace(m.find, m.replace));
    const run = await exec(suite, { cwd: copy, timeoutMs });
    writeFileSync(file, original);
    const status = run.timedOut ? 'error' : run.exitCode === 0 ? 'survived' : 'caught';
    const entry = { id: m.id, status, detail: status === 'survived' ? 'suite stayed green' : status === 'caught' ? `suite failed (exit ${run.exitCode})` : 'suite did not finish' };
    results.push(entry);
    onProgress(entry);
  }

  rmSync(work, { recursive: true, force: true });
  const caught = results.filter((r) => r.status === 'caught').length;
  const errors = results.filter((r) => r.status === 'error').length;
  return { baseline: 0, results, caught, total: list.length, errors, trust: Number((caught / list.length).toFixed(2)), baselineRed: false };
}

export function trustVerdict(trust) {
  if (trust >= 0.9) return 'the suite is a real check';
  if (trust >= 0.6) return 'notices the obvious, misses the subtle';
  return 'the suite is decorative';
}
