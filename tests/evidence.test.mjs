import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, prune } from '../harness/lib/evidence.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'qa-ev-'));

test('every test is indexed with its own screenshot, and the rest is marked missing', () => {
  const dir = tmp();
  mkdirSync(join(dir, 'test-results/login-should-fail'), { recursive: true });
  writeFileSync(join(dir, 'test-results/login-should-fail/login.png'), 'png');
  writeFileSync(join(dir, 'test-results/login-should-fail/login.webm'), 'webm');
  mkdirSync(join(dir, 'test-results/cart-total'), { recursive: true });
  writeFileSync(join(dir, 'test-results/cart-total/cart.png'), 'png');
  const res = collect({ cwd: dir });
  assert.equal(res.tests, 2);
  assert.match(res.index.tests['login-should-fail'].screenshot, /login\.png$/);
  assert.match(res.index.tests['login-should-fail'].video, /login\.webm$/);
  assert.ok(res.index.tests['cart-total'].missing.some((m) => m.kind === 'video'), 'a missing video must be reported, not implied');
});

test('no recorder at all is reported as missing, never as an empty field', () => {
  const dir = tmp();
  mkdirSync(join(dir, 'test-results/only-test'), { recursive: true });
  const res = collect({ cwd: dir });
  const entry = res.index.tests['only-test'];
  assert.equal(entry.screenshot, null);
  assert.ok(entry.missing.find((m) => m.kind === 'screenshot').reason);
});

test('retention prunes by age and by size, and says what it dropped', () => {
  const dir = tmp();
  const root = join(dir, '.qa/evidence');
  for (const name of ['2026-01-01T00-00-00-000Z', '2026-01-02T00-00-00-000Z', '2026-01-03T00-00-00-000Z']) {
    mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, name, 'a.png'), 'x'.repeat(1024));
  }
  const bySize = prune({ cwd: dir, maxBytes: 2048 });
  assert.equal(bySize.pruned.length, 1);
  const left = readdirSyncSafe(root);
  assert.equal(left.length, 2);
  const byAge = prune({ cwd: dir, keepDays: 0 });
  assert.equal(byAge.pruned.length, 2);
  assert.equal(existsSync(root), true);
  assert.equal(readdirSyncSafe(root).length, 0);
});

function readdirSyncSafe(p) {
  try { return readdirSync(p); } catch { return []; }
}
