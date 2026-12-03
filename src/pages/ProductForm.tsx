import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { STATUS_NEW, STATUS_VISIBLE, api, fileUrl, type Category, type Price, type Product, type Unit } from '../api';

interface VariantRow {
  key: number;
  /** id SKU đã có (khi sửa); undefined = SKU mới */
  productDetailId?: number;
  name: string;
  unitId: string;
  price: string;
  /** giá đang hiệu lực lúc tải — chỉ gửi giá mới khi khác (BE lưu lịch sử giá) */
  originalPrice?: string;
  active: boolean;
}
type ImageItem =
  | { key: number; kind: 'old'; imageId: number; url: string }
  | { key: number; kind: 'new'; file: File; url: string };

let seq = 0;
const newVariant = (unitId = ''): VariantRow => ({ key: ++seq, name: '', unitId, price: '', active: true });
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const imagePickerHint = 'Kéo thả ảnh hoặc bấm để chọn';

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

/** Giá base đang hiệu lực của một SKU. */
function activeBasePrice(prices?: Price[]) {
  const now = Date.now();
  const active = (prices ?? [])
    .filter((x) => x.priceType === 'base')
    .filter((x) => new Date(x.startAt).getTime() <= now && (!x.endAt || new Date(x.endAt).getTime() > now))
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime());
  return active.length ? String(Number(active[0].price)) : '';
}

export default function ProductForm() {
  const { id } = useParams();
  const productId = id ? Number(id) : null;
  const isEdit = productId != null;
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(isEdit);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [longDescription, setLongDescription] = useState('');
  const [origin, setOrigin] = useState('');
  const [visible, setVisible] = useState(true);
  const [baseStatus, setBaseStatus] = useState(STATUS_NEW);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [skippedImages, setSkippedImages] = useState(0);
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const imageDragDepth = useRef(0);
  const [primary, setPrimary] = useState(0);
  const [variants, setVariants] = useState<VariantRow[]>([newVariant()]);
  const [removedDetailIds, setRemovedDetailIds] = useState<number[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      api<Category[]>('/categories'),
      api<Unit[]>('/units'),
      isEdit ? api<{ data: Product & Record<string, any> }>(`/products/${productId}`) : Promise.resolve(null),
    ])
      .then(([cats, us, res]) => {
        setCategories(cats);
        const activeUnits = us.filter((u) => u.status === 1);
        setUnits(activeUnits);
        const def = activeUnits.find((u) => u.code === 'pcs') ?? activeUnits[0];
        if (res) {
          const p = res.data;
          setName(p.productName ?? '');
          setCategoryId(p.categoryId != null ? String(p.categoryId) : '');
          setShortDescription(p.shortDescription ?? '');
          setLongDescription(p.longDescription ?? '');
          setOrigin(p.origin ?? '');
          setVisible((p.status & STATUS_VISIBLE) !== 0);
          setBaseStatus(p.status & ~STATUS_VISIBLE);
          const imgs: ImageItem[] = (p.images ?? []).map((i: any) => ({
            key: ++seq,
            kind: 'old',
            imageId: i.imageId,
            url: fileUrl(i.imageUrl) ?? '',
          }));
          setImages(imgs);
          setPrimary(Math.max(0, (p.images ?? []).findIndex((i: any) => i.isPrimary)));
          const rows = (p.variants ?? [])
            .filter((v: any) => !v.deletedAt)
            .map((v: any) => {
              const price = activeBasePrice(v.prices);
              return {
                key: ++seq,
                productDetailId: v.productDetailId,
                name: v.name ?? '',
                unitId: v.unitId != null ? String(v.unitId) : def ? String(def.unitId) : '',
                price,
                originalPrice: price,
                active: v.status === 1,
              } satisfies VariantRow;
            });
          setVariants(rows.length ? rows : [newVariant(def ? String(def.unitId) : '')]);
        } else if (def) {
          setVariants((vs) => vs.map((v) => (v.unitId ? v : { ...v, unitId: String(def.unitId) })));
        }
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Không tải được dữ liệu.'))
      .finally(() => setLoading(false));
  }, [isEdit, productId]);

  useEffect(
    () => () => images.forEach((i) => i.kind === 'new' && URL.revokeObjectURL(i.url)),
    [], // chỉ dọn khi rời trang
  );

  const categoryOptions = useMemo(() => flattenCategories(categories), [categories]);
  const defaultUnit = units.find((u) => u.code === 'pcs') ?? units[0];

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const added = [...list]
      .filter((file) => imageTypes.includes(file.type))
      .map((file) => ({ key: ++seq, kind: 'new' as const, file, url: URL.createObjectURL(file) }));
    setSkippedImages(list.length - added.length);
    if (added.length) setImages((prev) => [...prev, ...added]);
  }

  function handleImageDragEnter(e: DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    if (++imageDragDepth.current === 1) setIsDraggingImages(true);
  }

  function handleImageDragLeave() {
    if (imageDragDepth.current > 0 && --imageDragDepth.current === 0) setIsDraggingImages(false);
  }

  function handleImageDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    imageDragDepth.current = 0;
    setIsDraggingImages(false);
    addFiles(e.dataTransfer.files);
  }

  function removeImage(idx: number) {
    setImages((prev) => {
      const it = prev[idx];
      if (it.kind === 'new') URL.revokeObjectURL(it.url);
      return prev.filter((_, i) => i !== idx);
    });
    setPrimary((p) => (idx === p ? 0 : idx < p ? p - 1 : p));
  }
  const updateVariant = (key: number, patch: Partial<VariantRow>) =>
    setVariants((vs) => vs.map((v) => (v.key === key ? { ...v, ...patch } : v)));
  function removeVariant(v: VariantRow) {
    if (v.productDetailId) setRemovedDetailIds((ids) => [...ids, v.productDetailId!]);
    setVariants((vs) => vs.filter((x) => x.key !== v.key));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Nhập tên sản phẩm.');
    if (!categoryId) return setError('Chọn danh mục.');
    if (!variants.length) return setError('Cần ít nhất một phân loại.');
    for (const [i, v] of variants.entries()) {
      const price = Number(v.price);
      if (v.price === '' || !Number.isFinite(price) || price < 0) return setError(`Giá của phân loại #${i + 1} không hợp lệ.`);
      if (variants.length > 1 && !v.name.trim()) return setError(`Nhập tên cho phân loại #${i + 1} (vd: Màu đỏ, 256GB).`);
    }

    const form = new FormData();
    form.append('productName', name.trim());
    form.append('categoryId', categoryId);
    form.append('shortDescription', shortDescription.trim());
    form.append('longDescription', longDescription.trim());
    form.append('origin', origin.trim());
    form.append('status', String((isEdit ? baseStatus : STATUS_NEW) | (visible ? STATUS_VISIBLE : 0)));
    const newFiles = images.filter((i): i is Extract<ImageItem, { kind: 'new' }> => i.kind === 'new');
    newFiles.forEach((img) => form.append('newImages', img.file));
    form.append(
      'variants',
      JSON.stringify(
        variants.map((v) => ({
          ...(v.productDetailId ? { productDetailId: v.productDetailId } : {}),
          name: v.name.trim() || 'Mặc định',
          unitId: v.unitId ? Number(v.unitId) : undefined,
          status: v.active ? 1 : 0,
          ...(!v.productDetailId || v.price !== v.originalPrice
            ? { prices: [{ price: Number(v.price), priceType: 'base' }] }
            : {}),
        })),
      ),
    );
    if (isEdit) {
      // Ảnh giữ lại + ảnh mới; ảnh cũ không có trong danh sách sẽ bị xoá.
      form.append(
        'imageManifest',
        JSON.stringify(
          images.map((img, i) =>
            img.kind === 'old'
              ? { imageId: img.imageId, isPrimary: i === primary }
              : { newImageIndex: newFiles.indexOf(img), isPrimary: i === primary },
          ),
        ),
      );
    } else {
      form.append('primaryImageIndex', String(primary));
    }

    setSaving(true);
    try {
      if (isEdit) {
        await api(`/products/${productId}`, { method: 'PUT', body: form });
        for (const detailId of removedDetailIds)
          await api(`/products/${productId}/variants/${detailId}`, { method: 'DELETE' });
      } else {
        await api('/products', { method: 'POST', body: form });
      }
      navigate('/products', { replace: true, state: { notice: isEdit ? `Đã lưu "${name.trim()}".` : `Đã thêm "${name.trim()}".` } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu sản phẩm thất bại.');
      setSaving(false);
    }
  }

  if (loading) return <div className="empty">Đang tải…</div>;
  if (isEdit && loadError && !name)
    return (
      <section>
        <div className="alert alert-error">{loadError}</div>
        <Link to="/products">← Danh sách</Link>
      </section>
    );

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>{isEdit ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}</h1>
          <p className="muted">
            {isEdit ? name : 'Sản phẩm mới sẽ hiện trên kidoedu.vn nếu bật "Hiển thị trên web".'}
          </p>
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
          <div
            className={`images${isDraggingImages ? ' is-dragging' : ''}`}
            onDragEnter={handleImageDragEnter}
            onDragLeave={handleImageDragLeave}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleImageDrop}
          >
            {images.map((img, i) => (
              <div key={img.key} className={`image-tile ${i === primary ? 'is-primary' : ''}`}>
                <img src={img.url} alt="" onClick={() => setPrimary(i)} />
                {i === primary && <span className="image-badge">Đại diện</span>}
                <button type="button" className="image-remove" onClick={() => removeImage(i)} aria-label="Bỏ ảnh">
                  ×
                </button>
              </div>
            ))}
            <label className="image-add">
              <input
                type="file"
                accept={imageTypes.join(',')}
                multiple
                aria-label={imagePickerHint}
                onChange={(e) => {
                  addFiles(e.currentTarget.files);
                  e.currentTarget.value = '';
                }}
              />
              <span>{isDraggingImages ? 'Thả ảnh vào đây' : imagePickerHint}</span>
            </label>
          </div>
          <div className="image-feedback small" role="status">
            {skippedImages > 0 && <p>Đã bỏ qua {skippedImages} file không phải ảnh</p>}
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
          <p className="muted small">
            Mỗi phân loại là một SKU bán riêng (vd: 128GB / 256GB). Chỉ một loại thì để trống tên.
            {isEdit && ' Không đổi được đơn vị tính của phân loại đã có đơn hàng/kho; bỏ phân loại đã bán thì nó chỉ bị ẩn.'}
          </p>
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
                        onClick={() => removeVariant(v)}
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
