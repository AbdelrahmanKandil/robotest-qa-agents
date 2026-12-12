import { scan as securityScan, render as renderSecurity, KINDS } from '../lib/security.mjs';

export async function securityCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const kinds = a.kinds ? String(a.kinds).split(',').map((k) => k.trim()) : KINDS;
  const unknown = kinds.filter((k) => !KINDS.includes(k));
  if (unknown.length) { console.error(`unknown kind(s): ${unknown.join(', ')}. Known: ${KINDS.join(', ')}`); return 2; }
  const res = await securityScan({ cwd, kinds, target: a.target ?? null });
  if (a.json) console.log(JSON.stringify(res, null, 2));
  else console.log(renderSecurity(res));
  const dirty = res.results.some((r) => r.status === 'ran' && r.findings > 0);
  return dirty ? 1 : res.gaps.length ? 2 : 0;
}
