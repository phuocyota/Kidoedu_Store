/** Gọi Kiduedu_BE. Token JWT lưu ở localStorage, hết hạn / 401 → về trang đăng nhập. */
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const STOREFRONT_URL = (import.meta.env.VITE_STOREFRONT_URL || 'https://kidoedu.vn').replace(/\/+$/, '');
export const TOKEN_KEY = 'kidoedu_store_token';

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY);
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    const msg = data && typeof data === 'object' && 'message' in data ? (data as { message: unknown }).message : null;
    throw new ApiError(
      Array.isArray(msg) ? msg.join(', ') : String(msg ?? `Lỗi ${res.status}`),
      res.status,
    );
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Ảnh BE trả dạng /uploads/x.png → URL đầy đủ qua API. */
export function fileUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${API_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

// ------------------------------------------------------------------ kiểu dữ liệu từ BE
export interface Category {
  categoryId: number;
  categoryName: string;
  parent?: { categoryId: number } | null;
}
export interface Unit {
  unitId: number;
  code: string;
  name: string;
  status: number;
}
export interface Price {
  price: string | number;
  priceType: string;
  startAt: string;
  endAt: string | null;
}
export interface ProductDetail {
  productDetailId: number;
  name: string;
  status: number;
  prices?: Price[];
}
export interface Product {
  productId: number;
  productName: string;
  slug: string;
  status: number;
  image: string | null;
  images?: { imageUrl: string }[];
  category?: Category | null;
  variants?: ProductDetail[];
  createdAt: string;
}
export interface Supplier {
  supplierId: string;
  supplierName: string;
  storeId?: number | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  createdAt: string;
}
export interface SupplierPage {
  data: Supplier[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Paged<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; last_page: number };
}

/** Bit trạng thái sản phẩm (BE): 1 = mới, 2 = nổi bật, 4 = hiển thị trên web. */
export const STATUS_NEW = 1;
export const STATUS_VISIBLE = 4;
