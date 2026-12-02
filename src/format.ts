import type { Product } from './api';

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
export const formatVnd = (n: number) => vnd.format(n);

/** Giá bán thấp nhất đang hiệu lực trong các SKU (promo nếu có, không thì base). */
export function currentPrice(p: Product): number | null {
  const now = Date.now();
  let best: number | null = null;
  for (const v of p.variants ?? []) {
    const active = (v.prices ?? []).filter(
      (x) => new Date(x.startAt).getTime() <= now && (!x.endAt || new Date(x.endAt).getTime() > now),
    );
    const promo = active.filter((x) => x.priceType === 'promo').map((x) => Number(x.price));
    const base = active.filter((x) => x.priceType === 'base').map((x) => Number(x.price));
    const price = promo.length ? Math.min(...promo) : base.length ? Math.min(...base) : null;
    if (price != null && (best == null || price < best)) best = price;
  }
  return best;
}

export const formatDate = (s: string) => new Date(s).toLocaleDateString('vi-VN');
