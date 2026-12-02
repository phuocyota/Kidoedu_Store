import type { Product } from './api';

const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
export const formatVnd = (n: number) => vnd.format(n);

/** Giá bán thấp nhất trong các SKU; mỗi SKU lấy giá mới nhất đang hiệu lực (promo nếu có, không thì base). */
export function currentPrice(p: Product): number | null {
  const now = Date.now();
  let best: number | null = null;
  for (const v of p.variants ?? []) {
    const active = (v.prices ?? []).filter(
      (x) => new Date(x.startAt).getTime() <= now && (!x.endAt || new Date(x.endAt).getTime() > now),
    );
    const latest = (type: string) =>
      active
        .filter((x) => x.priceType === type)
        .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())[0];
    const pick = latest('promo') ?? latest('base');
    const price = pick ? Number(pick.price) : null;
    if (price != null && (best == null || price < best)) best = price;
  }
  return best;
}

export const formatDate = (s: string) => new Date(s).toLocaleDateString('vi-VN');
