import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { STATUS_NEW, STATUS_VISIBLE, api, type Category, type Unit } from '../api';

interface VariantRow {
  key: number;
  name: string;
  unitId: string;
  price: string;
  active: boolean;
}
interface ImageItem {
  key: number;
  file: File;
  preview: string;
}

let seq = 0;
const newVariant = (unitId = ''): VariantRow => ({ key: ++seq, name: '', unitId, price: '', active: true });

/** Danh mục dạng cây → danh sách phẳng có thụt lề. */
function flattenCategories(list: Category[]) {
  const byParent = new Map<number | null, Category[]>();
  for (const c of list) {
    const pid = c.parent?.categoryId ?? null;
    byParent.set(pid, [...(byParent.get(pid) ?? []), c]);
  }
  const out: { id: number; label: string }[] = [];
  const walk = (pid: number | null, depth: number) => {
    for (const c of byParent.get(pid) ?? []) {
      out.push({ id: c.categoryId, label: `${'— '.repeat(depth)}${c.categoryName}` });
      walk(c.categoryId, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

export default function ProductCreate() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [longDescription, setLongDescription] = useState('');
  const [origin, setOrigin] = useState('');
  const [visible, setVisible] = useState(true);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [primary, setPrimary] = useState(0);
  const [variants, setVariants] = useState<VariantRow[]>([newVariant()]);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api<Category[]>('/categories'), api<Unit[]>('/units')])
      .then(([cats, us]) => {
        setCategories(cats);
        const active = us.filter((u) => u.status === 1);
        setUnits(active);
        const def = active.find((u) => u.code === 'pcs') ?? active[0];
        if (def) setVariants((vs) => vs.map((v) => (v.unitId ? v : { ...v, unitId: String(def.unitId) })));
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Không tải được danh mục / đơn vị tính.'));
  }, []);

  useEffect(() => () => images.forEach((i) => URL.revokeObjectURL(i.preview)), [images]);

  const categoryOptions = useMemo(() => flattenCategories(categories), [categories]);
  const defaultUnit = units.find((u) => u.code === 'pcs') ?? units[0];

  function addFiles(list: FileList | null) {
    if (!list) return;
    const added = [...list]
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({ key: ++seq, file, preview: URL.createObjectURL(file) }));
    setImages((prev) => [...prev, ...added]);
  }
  function removeImage(idx: number) {
    setImages((prev) => {
      URL.revokeObjectURL(prev[idx].preview);
      return prev.filter((_, i) => i !== idx);
    });
    setPrimary((p) => (idx === p ? 0 : idx < p ? p - 1 : p));
  }
  const updateVariant = (key: number, patch: Partial<VariantRow>) =>
    setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Nhập tên sản phẩm.');
    if (!categoryId) return setError('Chọn danh mục.');
    for (const [i, v] of variants.entries()) {
      const price = Number(v.price);
      if (v.price === '' || !Number.isFinite(price) || price < 0) return setError(`Giá của phân loại #${i + 1} không hợp lệ.`);
      if (variants.length > 1 && !v.name.trim()) return setError(`Nhập tên cho phân loại #${i + 1} (vd: Màu đỏ, 256GB).`);
    }

    const form = new FormData();
    form.append('productName', name.trim());
    form.append('categoryId', categoryId);
    if (shortDescription.trim()) form.append('shortDescription', shortDescription.trim());
    if (longDescription.trim()) form.append('longDescription', longDescription.trim());
    if (origin.trim()) form.append('origin', origin.trim());
    form.append('status', String(STATUS_NEW | (visible ? STATUS_VISIBLE : 0)));
    form.append('primaryImageIndex', String(primary));
    images.forEach((img) => form.append('newImages', img.file));
    form.append(
      'variants',
      JSON.stringify(
        variants.map((v) => ({
          name: v.name.trim() || 'Mặc định',
          unitId: v.unitId ? Number(v.unitId) : undefined,
          status: v.active ? 1 : 0,
          prices: [{ price: Number(v.price), priceType: 'base' }],
        })),
      ),
    );

    setSaving(true);
    try {
      await api('/products', { method: 'POST', body: form });
      navigate('/products', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu sản phẩm thất bại.');
      setSaving(false);
    }
  }

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Thêm sản phẩm</h1>
          <p className="muted">Sản phẩm mới sẽ hiện trên kidoedu.vn nếu bật "Hiển thị trên web".</p>
        </div>
        <Link to="/products" className="btn btn-ghost">
          ← Danh sách
        </Link>
      </div>
      {loadError && <div className="alert alert-error">{loadError}</div>}

      <form className="form-grid" onSubmit={submit}>
        <div className="card">
          <h2>Thông tin chung</h2>
          <label className="field">
            <span>Tên sản phẩm *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} required />
          </label>
          <div className="row">
            <label className="field">
              <span>Danh mục *</span>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                <option value="">— Chọn danh mục —</option>
                {categoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Xuất xứ</span>
              <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="vd: Việt Nam" />
            </label>
          </div>
          <label className="field">
            <span>Mô tả ngắn</span>
            <textarea rows={2} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} />
          </label>
          <label className="field">
            <span>Mô tả chi tiết</span>
            <textarea rows={6} value={longDescription} onChange={(e) => setLongDescription(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
            <span>Hiển thị trên web</span>
          </label>
        </div>

        <div className="card">
          <h2>Ảnh</h2>
          <p className="muted small">Bấm vào ảnh để chọn làm ảnh đại diện.</p>
          <div className="images">
            {images.map((img, i) => (
              <div key={img.key} className={`image-tile ${i === primary ? 'is-primary' : ''}`}>
                <img src={img.preview} alt="" onClick={() => setPrimary(i)} />
                {i === primary && <span className="image-badge">Đại diện</span>}
                <button type="button" className="image-remove" onClick={() => removeImage(i)} aria-label="Bỏ ảnh">
                  ×
                </button>
              </div>
            ))}
            <label className="image-add">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }} />
              <span>+ Thêm ảnh</span>
            </label>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>Phân loại & giá</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setVariants((vs) => [...vs, newVariant(defaultUnit ? String(defaultUnit.unitId) : '')])}
            >
              + Thêm phân loại
            </button>
          </div>
          <p className="muted small">Mỗi phân loại là một SKU bán riêng (vd: 128GB / 256GB). Chỉ một loại thì để trống tên.</p>
          <table className="table variants">
            <thead>
              <tr>
                <th>Tên phân loại</th>
                <th>Đơn vị tính</th>
                <th className="num">Giá bán (đ) *</th>
                <th>Đang bán</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {variants.map((v) => (
                <tr key={v.key}>
                  <td>
                    <input
                      value={v.name}
                      placeholder={variants.length > 1 ? 'vd: Màu đỏ' : 'Mặc định'}
                      onChange={(e) => updateVariant(v.key, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <select value={v.unitId} onChange={(e) => updateVariant(v.key, { unitId: e.target.value })}>
                      {units.map((u) => (
                        <option key={u.unitId} value={u.unitId}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="num">
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      inputMode="numeric"
                      value={v.price}
                      onChange={(e) => updateVariant(v.key, { price: e.target.value })}
                      required
                    />
                  </td>
                  <td>
                    <input type="checkbox" checked={v.active} onChange={(e) => updateVariant(v.key, { active: e.target.checked })} />
                  </td>
                  <td className="actions">
                    {variants.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setVariants((vs) => vs.filter((x) => x.key !== v.key))}
                      >
                        Bỏ
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-actions">
          <Link to="/products" className="btn btn-ghost">
            Huỷ
          </Link>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu sản phẩm'}
          </button>
        </div>
      </form>
    </section>
  );
}
