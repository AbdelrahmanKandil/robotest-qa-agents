// The suite an agent writes when nobody asks what a failure should look like.
// Every assertion here stays true when the money path is broken: it checks that the
// endpoint answered, never that the answer is right. Green, and worth nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('the catalog answers', () => {
  const app = createApp();
  const res = app({ method: 'GET', path: '/books' });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.ok(res.body.length >= 3);
});

test('an order is created', () => {
  const app = createApp();
  const res = app({ method: 'POST', path: '/orders', body: { items: [{ sku: 'B1', qty: 1 }] } });
  assert.equal(res.status, 201);
  assert.ok(res.body.id);
});

test('an unknown book is rejected', () => {
  const app = createApp();
  const res = app({ method: 'POST', path: '/orders', body: { items: [{ sku: 'ZZ', qty: 1 }] } });
  assert.equal(res.status, 404);
});
