import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { STATUS_VISIBLE, STOREFRONT_URL, api, fileUrl, type Paged, type Product } from '../api';
import { currentPrice, formatDate, formatVnd } from '../format';

const LIMIT = 20;

export default function ProductList() {
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const location = useLocation();
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (search) params.set('q', search);
      const res = await api<Paged<Product>>(`/products/admin?${params}`);
      setItems(res.data);
      setTotal(res.meta.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(p: Product) {
    if (!window.confirm(`Xoá sản phẩm "${p.productName}"?`)) return;
    setDeleting(p.productId);
    setNotice(null);
    setError(null);
    try {
      const res = await api<{ message: string; data: { mode: 'hard' | 'soft' } }>(`/products/${p.productId}`, {
        method: 'DELETE',
      });
      setNotice(
        res.data.mode === 'hard'
          ? `Đã xoá "${p.productName}".`
          : `"${p.productName}" đã có đơn hàng/kho nên được ẩn khỏi web thay vì xoá.`,
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Xoá thất bại.');
    } finally {
      setDeleting(null);
    }
  }

  const pages = Math.max(1, Math.ceil(total / LIMIT));

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Sản phẩm của tôi</h1>
          <p className="muted">{total} sản phẩm</p>
        </div>
        <Link to="/products/new" className="btn btn-primary">
          + Thêm sản phẩm
        </Link>
      </div>

      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <input placeholder="Tìm theo tên sản phẩm…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn">Tìm</button>
      </form>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card table-card">
        {loading ? (
          <div className="empty">Đang tải…</div>
        ) : items.length === 0 ? (
          <div className="empty">
            {search ? 'Không có sản phẩm khớp tìm kiếm.' : 'Chưa có sản phẩm nào.'}{' '}
            {!search && <Link to="/products/new">Thêm sản phẩm đầu tiên</Link>}
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>Danh mục</th>
                <th className="num">Giá bán</th>
                <th>SKU</th>
                <th>Trạng thái</th>
                <th>Ngày tạo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => {
                const img = fileUrl(p.image ?? p.images?.[0]?.imageUrl);
                const price = currentPrice(p);
                const visible = (p.status & STATUS_VISIBLE) !== 0;
                return (
                  <tr key={p.productId}>
                    <td>
                      <div className="product-cell">
                        {img ? <img src={img} alt="" className="thumb" /> : <div className="thumb thumb-empty" />}
                        <div>
                          <div className="strong">{p.productName}</div>
                          {visible && p.slug && (
                            <a
                              className="small"
                              href={`${STOREFRONT_URL}/productdetail/${p.slug}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Xem trên web ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>{p.category?.categoryName ?? <span className="muted">—</span>}</td>
                    <td className="num">{price != null ? formatVnd(price) : <span className="muted">Chưa có giá</span>}</td>
                    <td>{p.variants?.length ?? 0}</td>
                    <td>
                      <span className={`badge ${visible ? 'badge-on' : 'badge-off'}`}>{visible ? 'Đang bán' : 'Ẩn'}</span>
                    </td>
                    <td>{formatDate(p.createdAt)}</td>
                    <td className="actions">
                      <Link to={`/products/${p.productId}/edit`} className="btn btn-sm">
                        Sửa
                      </Link>{' '}
                      <button className="btn btn-danger btn-sm" disabled={deleting === p.productId} onClick={() => remove(p)}>
                        {deleting === p.productId ? 'Đang xoá…' : 'Xoá'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {pages > 1 && (
        <div className="pager">
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Trước
          </button>
          <span className="muted">
            Trang {page}/{pages}
          </span>
          <button className="btn btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Sau →
          </button>
        </div>
      )}
    </section>
  );
}
