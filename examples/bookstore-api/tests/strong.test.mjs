// The same feature, asserted against values computed by hand from the price list.
// Each test names the defect it would notice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

const order = (app, items) => app({ method: 'POST', path: '/orders', body: { items } });

test('total applies the 15% discount and 8% tax above 20.00', () => {
  // 2 x B1 = 25.00, discount 3.75, taxable 21.25, tax 1.70, total 22.95
  const res = order(createApp(), [{ sku: 'B1', qty: 2 }]);
  assert.equal(res.status, 201);
  assert.equal(res.body.subtotal, 25);
  assert.equal(res.body.discount, 3.75);
  assert.equal(res.body.tax, 1.7);
  assert.equal(res.body.total, 22.95);
});

test('a subtotal of exactly 20.00 gets no discount', () => {
  // 2 x B3 = 20.00, no discount, tax 1.60, total 21.60
  const res = order(createApp(), [{ sku: 'B3', qty: 2 }]);
  assert.equal(res.body.subtotal, 20);
  assert.equal(res.body.discount, 0);
  assert.equal(res.body.total, 21.6);
});

test('money is rounded to two decimals', () => {
  // 3 x B1 = 37.50, discount 5.625 -> 5.63, tax 2.55, total 34.42
  const res = order(createApp(), [{ sku: 'B1', qty: 3 }]);
  assert.equal(res.body.discount, 5.63);
  assert.equal(res.body.total, 34.42);
});

test('quantity multiplies the line total', () => {
  const res = order(createApp(), [{ sku: 'B1', qty: 2 }]);
  assert.equal(res.body.lines[0].lineTotal, 25);
});

test('an order decrements stock', () => {
  const app = createApp();
  order(app, [{ sku: 'B1', qty: 2 }]);
  const book = app({ method: 'GET', path: '/books/B1' });
  assert.equal(book.body.stock, 3);
});

test('ordering more than stock is refused with 409', () => {
  const res = order(createApp(), [{ sku: 'B1', qty: 6 }]);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'OUT_OF_STOCK');
});

test('a non-positive or fractional quantity is refused with 400', () => {
  const app = createApp();
  assert.equal(order(app, [{ sku: 'B1', qty: 0 }]).status, 400);
  assert.equal(order(app, [{ sku: 'B1', qty: 1.5 }]).status, 400);
});

test('an unknown book is refused with 404', () => {
  const res = order(createApp(), [{ sku: 'ZZ', qty: 1 }]);
  assert.equal(res.status, 404);
  assert.equal(res.body.code, 'BOOK_NOT_FOUND');
});
