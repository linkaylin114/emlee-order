import { productCategoryIds } from '../../utils/productCategories';
import { VndInput } from './VndInput';
import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import { DEMO_IMAGES } from '../../data/demoCatalog';
import type { CategoryRow, CollectionRow, EditableCatalogProduct, ProductEditorImage, VariantRow } from '../../types/catalog';
import { ProductImage } from '../ProductImage';
import { ImageImportPanel, type DriveImportFolder, type ImportedImage, type SourceTranslations, type TranslateOptions } from './ImageImportPanel';
import { estimateSellingPrice, type SellingPriceSettings, type PriceEstimateInputs } from '../../utils/sellingPriceEstimate';
import { formatVnd } from '../../utils/format';
import type { ProductSourceVariant, TranslatedSourceVariant } from './productSourceVariants';
import type { ProductSourceValues } from './productSourceDetails';

interface EditorProps {
  item?: EditableCatalogProduct;
  categories: CategoryRow[];
  collections: CollectionRow[];
  priceSettings: SellingPriceSettings;
  defaultCategory?: string;
  busy: boolean;
  onCancel: () => void;
  onAddCategory: (name: string) => Promise<string>;
  onReadDrive: (link: string) => Promise<DriveImportFolder>;
  onReadDriveHtml: (link: string, fileId: string) => Promise<string>;
  onTranslate: (fields: ProductSourceValues, variants: ProductSourceVariant[], options?: TranslateOptions) => Promise<SourceTranslations | null>;
  onSave: (product: ProductEditorValues) => void;
}

export interface ProductEditorValues {
  name: string;
  brand: string;
  category_id: string;
  category_ids: string[];
  origin: string;
  badge_text: string;
  sort_order: number;
  shelf_life: string;
  storage_note: string;
  short_description: string;
  description: string;
  collection_ids: string[];
  hidden: boolean;
  is_featured: boolean;
  images: ProductEditorImage[];
  variants: VariantRow[];
}

const input = 'w-full rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm';
const secondary = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm font-semibold disabled:opacity-45';
const heading = 'border-b border-[#ebdfd6] pb-2 text-base font-bold';

type EditorVariant = VariantRow & { pricing?: PriceEstimateInputs };

function newVariant(): EditorVariant {
  return {
    variant_id: `variant-${crypto.randomUUID()}`, product_id: '', variant_name: '',
    sku: '', price_vnd: 0, in_stock: true, is_default: true, sort_order: 0,
  };
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc ảnh từ máy.'));
    reader.readAsDataURL(file);
  });
}

export function ProductEditor({ item, categories, collections, priceSettings, defaultCategory, busy, onCancel, onAddCategory, onReadDrive, onReadDriveHtml, onTranslate, onSave }: EditorProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const product = item?.product;
  const update = item?.update;
  const [images, setImages] = useState<ProductEditorImage[]>(() =>
    (update?.images ?? product?.images ?? []).map(({ image_id, url }) => ({ image_id, url }))
  );
  const [variants, setVariants] = useState<EditorVariant[]>(() => {
    const initial = update?.variants ?? product?.variants;
    if (!initial?.length) return [newVariant()];
    const defaultId = (initial.find((variant) => variant.is_default) ?? initial[0]).variant_id;
    return initial.map((variant) => ({
      ...variant,
      price_vnd: update?.prices?.[variant.variant_id] ?? variant.price_vnd,
      in_stock: update?.stock?.[variant.variant_id] ?? variant.in_stock,
      is_default: variant.variant_id === defaultId,
    }));
  });
  const [categoryIds, setCategoryIds] = useState(() => product || update ? productCategoryIds(product, update) : defaultCategory ? [defaultCategory] : []);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showSamples, setShowSamples] = useState(false);
  const [showImport, setShowImport] = useState(!item);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const locked = busy || working;
  const capacity = Math.max(10, (update?.images ?? product?.images)?.length ?? 0);

  function changeVariant(id: string, change: Partial<EditorVariant>) {
    setVariants((current) => current.map((variant) => variant.variant_id === id ? { ...variant, ...change } : variant));
  }

  function removeVariant(id: string) {
    if (variants.length <= 1) return;
    const remaining = variants.filter((variant) => variant.variant_id !== id);
    if (!remaining.some((variant) => variant.is_default)) remaining[0] = { ...remaining[0], is_default: true };
    setVariants(remaining);
  }

  function moveImage(index: number, target: number) {
    const ordered = [...images];
    const [image] = ordered.splice(index, 1);
    ordered.splice(target, 0, image);
    setImages(ordered);
  }

  function removeImage(id: string) {
    setImages((current) => current.filter((image) => image.image_id !== id));
    setVariants((current) => current.map((variant) => variant.image_id === id ? { ...variant, image_id: undefined } : variant));
  }

  function addLink(url: string) {
    try {
      const value = url.trim();
      const local = DEMO_IMAGES.some((image) => image.url === value) || product?.images.some((image) => image.url === value)
        || update?.images?.some((image) => image.url === value);
      const parsed = local ? undefined : new URL(value);
      if ((!local && (parsed?.protocol !== 'https:' || parsed.username || parsed.password)) || value.length > 2000) throw new Error();
      if (images.length >= capacity) return;
      setImages((current) => [...current, { image_id: `image-${crypto.randomUUID()}`, url: value }]);
      setImageUrl('');
      setError('');
    } catch {
      setError('Dùng đường dẫn HTTPS hoặc chọn một ảnh có sẵn.');
    }
  }

  async function addFiles(files: File[]) {
    setError('');
    if (files.length + images.length > capacity) {
      setError(`Có thể lưu tối đa ${capacity} ảnh cho sản phẩm này.`);
      return;
    }
    if (files.some((file) => file.size > 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setError('Chọn ảnh JPEG, PNG hoặc WebP, tối đa 1 MB mỗi ảnh.');
      return;
    }
    setWorking(true);
    try {
      const added = await Promise.all(files.map(async (file) => ({
        image_id: `image-${crypto.randomUUID()}`, url: '', data: await readFile(file),
      })));
      setImages((current) => [...current, ...added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mở ảnh.');
    } finally {
      setWorking(false);
    }
  }

  async function addImported(selected: ImportedImage[]) {
    if (images.length + selected.length > capacity) throw new Error(`Chỉ còn chỗ cho ${capacity - images.length} ảnh.`);
    if (selected.some(({ file }) => file && file.size > 1024 * 1024)) {
      throw new Error('Ảnh từ máy tối đa 1 MB mỗi tệp. Hãy giảm dung lượng ảnh hoặc chọn ảnh khác.');
    }
    const converted = await Promise.all(selected.map(async ({ url, file, title }) => {
      const image_id = `image-${crypto.randomUUID()}`;
      if (file) {
        const extension = file.name.split('.').pop()?.toLowerCase();
        const mime = extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : `image/${extension}`;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
          if (url) return { image_id, url };
          throw new Error(`Tệp ${title} cần đổi sang JPEG, PNG hoặc WebP để tải lên.`);
        }
        const typed = new File([file], file.name, { type: mime });
        return { image_id, url: '', data: await readFile(typed) };
      }
      if (!url) throw new Error(`Không mở được ảnh ${title}.`);
      return { image_id, url };
    }));
    setImages((current) => {
      const seen = new Set(current.map((image) => image.data ?? image.url));
      const additions = converted.filter((image) => {
        const key = image.data ?? image.url;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return [...current, ...additions].slice(0, capacity);
    });
  }

  async function addCategory() {
    setWorking(true);
    setError('');
    try {
      const id = await onAddCategory(categoryName.trim());
      setCategoryIds((current) => [...current, id]);
      setCategoryName('');
      setAddingCategory(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo danh mục.');
    } finally {
      setWorking(false);
    }
  }

  function addSourceVariants(selected: TranslatedSourceVariant[]) {
    setVariants((current) => {
      const rows = current.length === 1 && !current[0].variant_name && !current[0].price_vnd && !current[0].sku
        ? [] : [...current];
      for (const imported of selected) {
        const match = rows.findIndex((row) => imported.sku
          ? row.sku === imported.sku || row.variant_id === imported.sku
          : row.variant_name === imported.name);
        const pricing: PriceEstimateInputs = { couponCny: imported.couponCny, weightGrams: imported.weightGrams };
        if (match >= 0) {
          rows[match] = { ...rows[match], variant_name: imported.name.trim(), pricing };
        } else if (rows.length < 100) {
          rows.push({
            ...newVariant(), variant_name: imported.name.trim(), sku: imported.sku, pricing,
            price_vnd: estimateSellingPrice(pricing, priceSettings) ?? 0, is_default: rows.length === 0,
          });
        }
      }
      return rows;
    });
  }

  function applySourceFields(values: ProductSourceValues) {
    for (const [name, value] of Object.entries(values)) {
      const control = formRef.current?.elements.namedItem(name);
      if (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) {
        control.value = control.maxLength >= 0 ? value.slice(0, control.maxLength) : value;
      }
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (key: string) => String(values.get(key) ?? '').trim();
    onSave({
      name: text('name'), brand: text('brand'), category_id: categoryIds[0] ?? '', category_ids: categoryIds,
      origin: text('origin'), badge_text: text('badge_text'), sort_order: Number(values.get('sort_order')),
      shelf_life: text('shelf_life'), storage_note: text('storage_note'),
      short_description: update?.short_description ?? product?.short_description ?? '', description: text('description'),
      collection_ids: values.getAll('collections').map(String), hidden: !values.has('visible'),
      is_featured: values.has('featured'), images, variants: variants.map(({ pricing, ...variant }) => variant),
    });
  }

  return (
    <form ref={formRef} onSubmit={save} className="space-y-6">
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <section className="space-y-3 rounded-xl border border-[#ddcbbd] bg-[#f8f1ea] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold">Lấy thông tin từ HTML hoặc Google Drive</h3>
          <button type="button" className={secondary} aria-expanded={showImport} onClick={() => setShowImport(!showImport)}>
            {showImport ? 'Thu gọn' : 'Mở phần nhập'}
          </button>
        </div>
        {showImport && <ImageImportPanel priceSettings={priceSettings} capacity={capacity - images.length} busy={locked} onReadDrive={onReadDrive} onReadDriveHtml={onReadDriveHtml}
          onTranslate={onTranslate} onApplyDetails={applySourceFields} onApplyVariants={addSourceVariants} onAdd={addImported} />}
      </section>

      <fieldset disabled={locked} className="space-y-4">
        <h3 className={heading}>Thông tin sản phẩm &amp; danh mục</h3>
        <label className="block space-y-1 text-sm font-semibold">Tên sản phẩm
          <input className={input} required name="name" maxLength={200} defaultValue={update?.name ?? product?.name} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold">
              <span id="product-category-label">Danh mục</span>
              <button type="button" onClick={() => setAddingCategory(!addingCategory)} className="text-xs underline">Tạo danh mục nhanh</button>
            </div>
            <div role="group" aria-labelledby="product-category-label" className="flex flex-wrap gap-x-4 gap-y-2 py-2 text-sm">
              {categories.map(({ category_id: id, name }) => (
                <label key={id} className="flex items-center gap-2">
                  <input type="checkbox" checked={categoryIds.includes(id)} onChange={(event) => {
                    const checked = event.target.checked;
                    setCategoryIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
                  }} /> {name}
                </label>
              ))}
            </div>
            {addingCategory && <div className="flex gap-2">
              <input className={input} aria-label="Tên danh mục mới" placeholder="Tên danh mục mới" maxLength={100} value={categoryName}
                onChange={(event) => setCategoryName(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (categoryName.trim()) void addCategory(); } }} />
              <button type="button" className={secondary} disabled={!categoryName.trim()} onClick={() => void addCategory()}>Tạo</button>
            </div>}
          </div>
          {([
            ['brand', 'Thương hiệu / Nhà sản xuất', 100, update?.brand ?? product?.brand],
            ['origin', 'Xuất xứ', 100, update?.origin ?? product?.origin],
            ['badge_text', 'Nhãn nổi bật', 100, update?.badge_text ?? product?.badge_text],
            ['shelf_life', 'Hạn sử dụng', 200, update?.shelf_life ?? product?.shelf_life],
            ['storage_note', 'Bảo quản', 300, update?.storage_note ?? product?.storage_note],
          ] as const).map(([name, label, maxLength, value]) => (
            <label className="block space-y-1 text-sm font-semibold" key={name}>{label}
              <input className={input} name={name} maxLength={maxLength} defaultValue={value} />
            </label>
          ))}
          <label className="block space-y-1 text-sm font-semibold">Thứ tự
            <input className={input} type="number" min={0} step={1} name="sort_order" defaultValue={update?.sort_order ?? product?.sort_order ?? 0} />
          </label>
        </div>
        <label className="block space-y-1 text-sm font-semibold">Mô tả chi tiết
          <textarea className={input} name="description" maxLength={2000} rows={4} placeholder="Vị lúc mới ăn, độ giòn hay mềm, hậu vị và khẩu vị phù hợp…" defaultValue={update?.description ?? product?.description} />
        </label>
        {!!collections.length && <fieldset>
          <legend className="mb-2 text-sm font-semibold">Bộ sưu tập</legend>
          <div className="flex flex-wrap gap-2">
            {collections.map((collection) => (
              <label key={collection.collection_id} className="flex items-center gap-2 rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm">
                <input type="checkbox" name="collections" value={collection.collection_id}
                  defaultChecked={(update?.collection_ids ?? product?.collection_ids)?.includes(collection.collection_id)} /> {collection.name}
              </label>
            ))}
          </div>
        </fieldset>}
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <label className="flex items-center gap-2"><input type="checkbox" name="visible" defaultChecked={!update?.hidden} /> Hiển thị bán trên web</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="featured" defaultChecked={update?.is_featured ?? product?.is_featured} /> Đưa vào Emlee’s Picks</label>
        </div>
      </fieldset>

      <fieldset disabled={locked} className="space-y-4">
        <h3 className={heading}>Hình ảnh sản phẩm ({images.length}/{capacity})</h3>
        {!!images.length && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {images.map((image, index) => (
            <div key={image.image_id} className="overflow-hidden rounded-xl border border-[#ddcbbd] bg-white">
              <div className="aspect-square bg-[#f4e7da]">
                <ProductImage key={image.data ?? image.url} src={image.data ?? image.url} alt={index ? `Ảnh ${index + 1}` : 'Ảnh bìa'} />
              </div>
              <div className="p-2">
                <p className="text-xs font-semibold">{index === 0 ? 'Ảnh bìa' : `Ảnh ${index + 1}`}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <button type="button" className="rounded p-1 hover:bg-[#f3e8dd] disabled:opacity-35" disabled={index === 0}
                    aria-label={`Đưa ảnh ${index + 1} lên trước`} onClick={() => moveImage(index, index - 1)}><ArrowLeft size={16} /></button>
                  <button type="button" className="rounded p-1 hover:bg-[#f3e8dd] disabled:opacity-35" disabled={index === images.length - 1}
                    aria-label={`Đưa ảnh ${index + 1} ra sau`} onClick={() => moveImage(index, index + 1)}><ArrowRight size={16} /></button>
                  <button type="button" className="rounded p-1 text-red-800 hover:bg-red-50"
                    aria-label={`Gỡ ảnh ${index + 1}`} onClick={() => removeImage(image.image_id)}><Trash2 size={16} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>}
        <div className="flex flex-wrap gap-2">
          <input className={`${input} min-w-40 flex-1`} aria-label="Link ảnh" placeholder="https://..." value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addLink(imageUrl); } }} />
          <button type="button" className={secondary} disabled={!imageUrl.trim() || images.length >= capacity} onClick={() => addLink(imageUrl)}><ImagePlus size={16} /> Thêm link</button>
          <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#7b3d28] px-3 py-2 text-sm font-bold text-white focus-within:ring-2 focus-within:ring-[#7b3d28] focus-within:ring-offset-2 has-[:disabled]:opacity-50">
            <Upload size={16} /> Chọn tệp ảnh
            <input type="file" aria-label="Chọn tệp ảnh" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={images.length >= capacity}
              onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void addFiles(files); }} />
          </label>
          <button type="button" className={secondary} aria-expanded={showSamples} onClick={() => setShowSamples(!showSamples)}>Ảnh mẫu có sẵn</button>
        </div>
        {showSamples && <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {[...new Map(DEMO_IMAGES.map((image) => [image.url, image])).values()].slice(0, 12).map((image) => (
            <button type="button" key={image.url} disabled={images.length >= capacity}
              onClick={() => addLink(image.url)} aria-label={`Thêm ${image.alt_text || 'ảnh mẫu'}`}
              className="aspect-square overflow-hidden rounded-lg border border-[#ddcbbd] hover:ring-2 hover:ring-[#7b3d28] disabled:opacity-40">
              <ProductImage src={image.url} alt={image.alt_text} />
            </button>
          ))}
        </div>}
      </fieldset>

      <fieldset disabled={locked} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ebdfd6] pb-2">
          <h3 className="text-base font-bold">Phân loại &amp; giá bán ({variants.length})</h3>
          <button type="button" className={`${secondary} bg-[#fff0ce]`} disabled={variants.length >= 100}
            onClick={() => setVariants((current) => [...current, { ...newVariant(), is_default: false }])}><Plus size={17} /> Thêm phân loại</button>
        </div>
        {variants.map((variant, index) => {
          const pricing = variant.pricing ?? {};
          const estimate = estimateSellingPrice(pricing, priceSettings);
          return (
          <div key={variant.variant_id} className="space-y-3 rounded-xl border border-[#e5d7c9] bg-[#f8f1ea] p-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <strong>Phân loại {index + 1}</strong>
              <label className="flex items-center gap-1.5"><input type="radio" name="defaultVariant" checked={variant.is_default}
                onChange={() => setVariants((current) => current.map((row) => ({ ...row, is_default: row.variant_id === variant.variant_id })))} /> Mặc định</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={variant.in_stock}
                onChange={(event) => changeVariant(variant.variant_id, { in_stock: event.target.checked })} /> Còn hàng</label>
              <button type="button" className="ml-auto inline-flex items-center gap-1 text-red-800 disabled:opacity-40" disabled={variants.length === 1}
                onClick={() => removeVariant(variant.variant_id)}><Trash2 size={15} /> Xóa phân loại</button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              <label className="space-y-1 text-sm font-semibold md:col-span-2">Tên phân loại
                <input className={input} required maxLength={200} value={variant.variant_name} onChange={(event) => changeVariant(variant.variant_id, { variant_name: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm font-semibold">Giá bán (VNĐ)
                <VndInput className={input} required positive value={variant.price_vnd || undefined}
                  onValueChange={(value) => changeVariant(variant.variant_id, { price_vnd: value ?? 0 })} />
              </label>
              <label className="space-y-1 text-sm font-semibold">Giá gốc (VNĐ)
                <VndInput className={input} positive value={variant.compare_at_price_vnd}
                  onValueChange={(value) => changeVariant(variant.variant_id, { compare_at_price_vnd: value })} />
              </label>
              {([['flavor', 'Hương vị', 120], ['weight_or_pack', 'Trọng lượng / Quy cách', 120], ['sku', 'Mã SKU', 100]] as const).map(([key, label, maxLength]) => (
                <label key={key} className="space-y-1 text-sm font-semibold">{label}
                  <input className={input} maxLength={maxLength} value={variant[key] ?? ''}
                    onChange={(event) => changeVariant(variant.variant_id, { [key]: event.target.value })} />
                </label>
              ))}
              <label className="space-y-1 text-sm font-semibold">Ảnh của phân loại
                <select className={input} value={variant.image_id ?? ''}
                  onChange={(event) => changeVariant(variant.variant_id, { image_id: event.target.value || undefined })}>
                  <option value="">Theo ảnh bìa</option>
                  {images.map((image, imageIndex) => <option key={image.image_id} value={image.image_id}>{imageIndex ? `Ảnh ${imageIndex + 1}` : 'Ảnh 1 (Ảnh bìa)'}</option>)}
                </select>
              </label>
            </div>
            <details open={variant.pricing !== undefined} className="rounded-lg border border-[#e5d7c9] bg-[#fffdf9] p-3">
              <summary className="cursor-pointer text-sm font-semibold">Tính giá theo Google Sheet{estimate !== undefined ? ` · ${formatVnd(estimate)}` : ''}</summary>
              <div className="mt-3 grid items-end gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-sm font-semibold">Giá sau coupon (CNY)
                  <input className={input} type="number" min={0} step="0.01" value={pricing.couponCny ?? ''}
                    onChange={(event) => changeVariant(variant.variant_id, { pricing: {
                      ...pricing, couponCny: event.target.value === '' ? undefined : Number(event.target.value),
                    } })} />
                </label>
                <label className="space-y-1 text-sm font-semibold">Khối lượng cả SKU (g)
                  <input className={input} type="number" min="0.01" step="any" value={pricing.weightGrams ?? ''}
                    onChange={(event) => changeVariant(variant.variant_id, { pricing: {
                      ...pricing, weightGrams: event.target.value === '' ? undefined : Number(event.target.value),
                    } })} />
                </label>
                <button type="button" className={secondary} disabled={estimate === undefined}
                  onClick={() => changeVariant(variant.variant_id, { price_vnd: estimate ?? variant.price_vnd })}>Điền giá đề xuất</button>
              </div>
              <p className="mt-2 text-xs text-[#715648]">
                Tỷ giá {priceSettings.exchangeRate.toLocaleString('vi-VN')} ₫/CNY · Ship {formatVnd(priceSettings.shippingPerKg)}/kg ·
                Lãi {formatVnd(priceSettings.profitBelow)} hoặc {formatVnd(priceSettings.profitAtOrAbove)} theo ngưỡng tiền hàng {formatVnd(priceSettings.profitThreshold)}.
              </p>
            </details>
          </div>
          );
        })}
      </fieldset>

      <footer className="sticky bottom-0 -mx-5 -mb-5 flex flex-wrap justify-end gap-2 border-t border-[#ebdfd6] bg-[#fffdf9] px-5 py-3">
        <button type="button" disabled={locked} className={secondary} onClick={onCancel}>Hủy</button>
        <button type="submit" disabled={locked} className="rounded-lg bg-[#7b3d28] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45">
          {item ? 'Lưu cập nhật sản phẩm' : 'Tạo sản phẩm'}
        </button>
      </footer>
    </form>
  );
}
