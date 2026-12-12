// A fresh store per app instance, so tests never share state.
export function createStore() {
  return {
    books: [
      { id: 'B1', title: 'Clean Code', price: 12.5, stock: 5 },
      { id: 'B2', title: 'The Art of Software Testing', price: 25, stock: 2 },
      { id: 'B3', title: 'Testing in Practice', price: 10, stock: 4 },
    ],
    orders: new Map(),
    nextOrderId: 1,
  };
}
