import test from 'node:test';
import assert from 'node:assert/strict';
import { runAudit, trustVerdict } from '../harness/lib/audit.mjs';

const root = new URL('..', import.meta.url).pathname;
const cwd = `${root}examples/bookstore-api`;
const mutations = `${cwd}/mutations.json`;

test('a status-only suite is decorative', async () => {
  const res = await runAudit({ cwd, suite: 'node --test tests/weak.test.mjs', mutations, timeoutMs: 60000 });
  assert.equal(res.total, 9);
  assert.equal(res.caught, 1, 'the weak suite only notices the 404 case');
  assert.equal(res.trust, 0.11);
  assert.equal(trustVerdict(res.trust), 'the suite is decorative');
});

test('a suite that asserts outcomes catches every mutation', async () => {
  const res = await runAudit({ cwd, suite: 'node --test tests/strong.test.mjs', mutations, timeoutMs: 60000 });
  assert.equal(res.caught, 9);
  assert.equal(res.trust, 1);
  assert.equal(trustVerdict(res.trust), 'the suite is a real check');
});

test('a mutation that does not apply is an error, not a catch', async () => {
  const res = await runAudit({
    cwd,
    suite: 'node --test tests/strong.test.mjs',
    mutations: { mutations: [{ id: 'nope', file: 'src/orders.js', find: 'this string is not there', replace: '' }] },
    timeoutMs: 60000,
  });
  assert.equal(res.results[0].status, 'error');
  assert.equal(res.caught, 0);
  assert.equal(res.trust, 0);
});
