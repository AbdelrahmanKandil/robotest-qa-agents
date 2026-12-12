// A product small enough to read in one sitting. It exists so the first audit has something
// real to break: two mutations, two tests. Replace it with your own code once you have run it.
export const TAX_RATE = 0.08;

export const money = (n) => Math.round(n * 100) / 100;

export function total(lines) {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  return money(subtotal * (1 + TAX_RATE));
}
