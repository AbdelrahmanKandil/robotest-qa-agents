import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A .env reader with no dependency. Real environment variables always win, so CI secrets
// are never shadowed by a file someone left in the checkout.
export function loadEnv(root, base = process.env) {
  const path = join(root, '.env');
  if (!existsSync(path)) return { ...base };
  const out = { ...base };
  for (const raw of readFileSync(path, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    const [, key, value] = m;
    if (out[key] !== undefined && out[key] !== '') continue;
    out[key] = value.replace(/^["']|["']$/g, '');
  }
  return out;
}

export function missing(env, keys) {
  return keys.filter((k) => !env[k]);
}
