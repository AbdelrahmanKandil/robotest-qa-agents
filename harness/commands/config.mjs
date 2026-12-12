import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export async function configCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  // A config file names the environment variable; it never holds the secret.
  const raw = readFileSync(join(root, 'qa.config.json'), 'utf8');
  const suspects = [];
  const walk = (obj, path = '') => {
    for (const [k, v] of Object.entries(obj ?? {})) {
      const p = path ? `${path}.${k}` : k;
      if (v && typeof v === 'object') walk(v, p);
      else if (typeof v === 'string' && /(token|secret|password|apikey|api_key|pat)$/i.test(k) && v.length > 3) suspects.push(`${p} holds a value; use the env var name instead`);
      else if (typeof v === 'string' && v.length >= 32 && /^[A-Za-z0-9_\-]{32,}$/.test(v)) suspects.push(`${p} looks like a credential (${v.length} chars)`);
    }
  };
  walk(JSON.parse(raw));
  if (suspects.length) { console.error(suspects.join('\n')); return 1; }
  console.log('qa.config.json holds names, not secrets');
  return 0;
}
