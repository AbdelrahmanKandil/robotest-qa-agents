import test from 'node:test';
import assert from 'node:assert/strict';
import { total } from './cart.mjs';

test('a line is priced by quantity', () => {
  assert.equal(total([{ price: 10, qty: 3 }]), 32.4);
});

test('tax is eight percent', () => {
  assert.equal(total([{ price: 100, qty: 1 }]), 108);
});
