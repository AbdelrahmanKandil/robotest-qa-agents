import { ApiError } from './errors.js';

export const DISCOUNT_RATE = 0.15;
export const DISCOUNT_THRESHOLD = 20;
export const TAX_RATE = 0.08;

const money = (n) => Math.round(n * 100) / 100;

// The money path: validation, discount, tax, stock. Every branch here is a defect waiting
// to happen, which is why the example exists.
export function createOrder(store, items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'EMPTY_ORDER', 'an order needs at least one item');
  }

  const lines = items.map(({ sku, qty }) => {
    const book = store.books.find((b) => b.id === sku);
    if (!book) throw new ApiError(404, 'BOOK_NOT_FOUND', `no book with id ${sku}`);
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new ApiError(400, 'BAD_QUANTITY', 'quantity must be a positive integer');
    }
    if (qty > book.stock) {
      throw new ApiError(409, 'OUT_OF_STOCK', `only ${book.stock} of ${sku} left`);
    }
    return { sku, qty, unitPrice: book.price, lineTotal: money(book.price * qty) };
  });

  const subtotal = money(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const discount = money(subtotal > DISCOUNT_THRESHOLD ? subtotal * DISCOUNT_RATE : 0);
  const tax = money((subtotal - discount) * TAX_RATE);
  const total = money(subtotal - discount + tax);

  for (const line of lines) {
    const book = store.books.find((b) => b.id === line.sku);
    book.stock -= line.qty;
  }

  const order = { id: `O${store.nextOrderId++}`, lines, subtotal, discount, tax, total };
  store.orders.set(order.id, order);
  return order;
}
