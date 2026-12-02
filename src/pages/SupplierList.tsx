import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, type Supplier, type SupplierPage } from '../api';
import { formatDate } from '../format';

const LIMIT = 20;
type Draft = Pick<Supplier, 'supplierName' | 'phone' | 'email' | 'address' | 'note'>;
const EMPTY: Draft = { supplierName: '', phone: '', email: '', address: '', note: '' };

function message(e: unknown, fallback: string) {
  if (e instanceof ApiError && e.status === 403)
    return 'Tài khoản chưa có quyền nhà cung cấp. Hãy đăng xuất rồi đăng nhập lại để nhận quyền mới.';
  return e instanceof Error ? e.message : fallback;
}

/** Nhà cung cấp của cửa hàng (BE chỉ trả nhà cung cấp do tài khoản này tạo). */
export default function SupplierList() {
  const [items, setItems] = useState<Supplier[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
      if (search) params.set('keyword', search);
      const res = await api<SupplierPage>(`/suppliers?${params}`);
      setItems(res.data);
      setTotal(res.total);
    } catch (e) {
      setError(message(e, 'Không tải được danh sách nhà cung cấp.'));
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  function open(s: Supplier | 'new') {
    setEditing(s);
    setFormError(null);
    setNotice(null);
    setDraft(
      s === 'new'
        ? EMPTY
        : { supplierName: s.supplierName, phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', note: s.note ?? '' },
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft.supplierName?.trim()) return setFormError('Nhập tên nhà cung cấp.');
    setSaving(true);
    setFormError(null);
    // Trường để trống: gửi chuỗi rỗng khi sửa (BE lưu NULL), bỏ qua khi tạo mới.
    const body: Record<string, string> = {};
    for (const [k, v] of Object.entries(draft)) {
      const val = String(v ?? '').trim();
      if (val || editing !== 'new') body[k] = val;
    }
    try {
      if (editing === 'new') {
        await api('/suppliers', { method: 'POST', body: JSON.stringify(body) });
        setNotice(`Đã thêm "${body.supplierName}".`);
      } else if (editing) {
        await api(`/suppliers/${editing.supplierId}`, { method: 'PATCH', body: JSON.stringify(body) });
        setNotice(`Đã cập nhật "${body.supplierName}".`);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(message(err, 'Lưu thất bại.'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(s: Supplier) {
    if (!window.confirm(`Xoá nhà cung cấp "${s.supplierName}"?`)) return;
    setDeleting(s.supplierId);
    setError(null);
    setNotice(null);
    try {
      await api(`/suppliers/${s.supplierId}`, { method: 'DELETE' });
      setNotice(`Đã xoá "${s.supplierName}".`);
      if (items.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (e) {
      setError(message(e, 'Xoá thất bại.'));
    } finally {
      setDeleting(null);
    }
  }

  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Nhà cung cấp</h1>
          <p className="muted">{total} nhà cung cấp của cửa hàng</p>
        </div>
        <button className="btn btn-primary" onClick={() => open('new')}>
          + Thêm nhà cung cấp
        </button>
      </div>

      {editing && (
        <form className="card form-grid supplier-form" onSubmit={save}>
          <h2>{editing === 'new' ? 'Thêm nhà cung cấp' : `Sửa: ${editing.supplierName}`}</h2>
          {formError && <div className="alert alert-error">{formError}</div>}
          <label className="field">
            <span>Tên nhà cung cấp *</span>
            <input value={draft.supplierName} onChange={set('supplierName')} maxLength={255} autoFocus required />
          </label>
          <div className="row">
            <label className="field">
              <span>Số điện thoại</span>
              <input value={draft.phone ?? ''} onChange={set('phone')} maxLength={20} inputMode="tel" />
            </label>
            <label className="field">
              <span>Email</span>
              <input type="email" value={draft.email ?? ''} onChange={set('email')} maxLength={255} />
            </label>
          </div>
          <label className="field">
            <span>Địa chỉ</span>
            <input value={draft.address ?? ''} onChange={set('address')} maxLength={1000} />
          </label>
          <label className="field">
            <span>Ghi chú</span>
            <textarea rows={2} value={draft.note ?? ''} onChange={set('note')} maxLength={2000} />
          </label>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setEditing(null)} disabled={saving}>
              Huỷ
            </button>
            <button className="btn btn-primary" disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      )}

      <form
        className="toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setSearch(q.trim());
        }}
      >
        <input placeholder="Tìm theo tên, SĐT, email…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn">Tìm</button>
      </form>

      {notice && <div className="alert alert-success">{notice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card table-card">
        {loading ? (
          <div className="empty">Đang tải…</div>
        ) : items.length === 0 ? (
          <div className="empty">{search ? 'Không có nhà cung cấp khớp tìm kiếm.' : 'Chưa có nhà cung cấp nào.'}</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Nhà cung cấp</th>
                <th>Liên hệ</th>
                <th>Địa chỉ</th>
                <th>Ngày tạo</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.supplierId}>
                  <td>
                    <div className="strong">{s.supplierName}</div>
                    {s.note && <div className="small muted">{s.note}</div>}
                  </td>
                  <td>
                    {s.phone && <div>{s.phone}</div>}
                    {s.email && <div className="small muted">{s.email}</div>}
                    {!s.phone && !s.email && <span className="muted">—</span>}
                  </td>
                  <td>{s.address || <span className="muted">—</span>}</td>
                  <td>{formatDate(s.createdAt)}</td>
                  <td className="actions">
                    <button className="btn btn-sm" onClick={() => open(s)}>
                      Sửa
                    </button>{' '}
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={deleting === s.supplierId}
                      onClick={() => remove(s)}
                    >
                      {deleting === s.supplierId ? 'Đang xoá…' : 'Xoá'}
                    </button>
                  </td>
                </tr>
              ))}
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
