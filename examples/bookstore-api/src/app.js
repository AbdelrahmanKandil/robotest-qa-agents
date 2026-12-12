import { createStore } from './store.js';
import { createOrder } from './orders.js';
import { ApiError } from './errors.js';

// A request in, a response out. No socket, no framework: the whole contract is visible in
// one file, which is what makes the tests (and the mutations) meaningful.
export function createApp() {
  const store = createStore();

  return function handle({ method, path, body }) {
    try {
      if (method === 'GET' && path === '/books') {
        return { status: 200, body: store.books.map(({ id, title, price, stock }) => ({ id, title, price, stock })) };
      }
      const bookMatch = /^\/books\/([A-Za-z0-9]+)$/.exec(path);
      if (method === 'GET' && bookMatch) {
        const book = store.books.find((b) => b.id === bookMatch[1]);
        if (!book) throw new ApiError(404, 'BOOK_NOT_FOUND', 'no such book');
        return { status: 200, body: { ...book } };
      }
      if (method === 'POST' && path === '/orders') {
        return { status: 201, body: createOrder(store, body?.items) };
      }
      const orderMatch = /^\/orders\/([A-Za-z0-9]+)$/.exec(path);
      if (method === 'GET' && orderMatch) {
        const order = store.orders.get(orderMatch[1]);
        if (!order) throw new ApiError(404, 'ORDER_NOT_FOUND', 'no such order');
        return { status: 200, body: order };
      }
      return { status: 404, body: { code: 'NO_ROUTE', message: `${method} ${path}` } };
    } catch (err) {
      if (err instanceof ApiError) return { status: err.status, body: { code: err.code, message: err.message } };
      throw err;
    }
  };
}
