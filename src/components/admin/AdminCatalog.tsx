import { productCategoryIds } from '../../utils/productCategories';
import { orderPicks } from '../../utils/picksOrder';
import type { User } from 'firebase/auth';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Eye, FolderPlus, Package, Plus, Search, Star, X } from 'lucide-react';
import { STORE_CATEGORIES } from '../../data/storeCategories';
import { formatVnd, normalizeVietnamese } from '../../utils/format';
import { ProductImage } from '../ProductImage';
import { ProductEditor, type ProductEditorValues } from './ProductEditor';
import { PricingSettingsPanel } from './PricingSettingsPanel';
import { SHEET_PRICE_SETTINGS, type SellingPriceSettings } from '../../utils/sellingPriceEstimate';
import type { DriveImportFolder, SourceTranslations, TranslateOptions } from './ImageImportPanel';
import { readTranslation, writeTranslations } from './translationCache';
import { productSourceFields, type ProductSourceValues } from './productSourceDetails';
import type { ProductSourceVariant } from './productSourceVariants';
import type { CategoryRow, CollectionRow, EditableCatalogProduct, ManualProductUpdate } from '../../types/catalog';

interface CatalogResponse {
  picksOrder?: string[];
  source: 'demo' | 'google_sheets' | 'manual';
  products: EditableCatalogProduct[];
  categories: CategoryRow[];
  pricing: SellingPriceSettings;
  collections: CollectionRow[];
}

const pageButtonClass = 'rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 font-semibold disabled:opacity-40';
const inputClass = 'w-full rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm';

function CatalogDialog({ title, busy, onClose, children, wide }: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="catalog-dialog-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] ${wide ? 'max-w-5xl' : 'max-w-xl'} overflow-auto rounded-2xl border border-[#dfd2c8] bg-[#fffdf9] p-0 text-[#412e24] shadow-xl backdrop:bg-[#281810]/45`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#ebdfd6] bg-[#fffdf9] px-5 py-4">
        <h2 id="catalog-dialog-title" className="text-lg font-bold">{title}</h2>
        <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose} className="rounded-lg p-2 hover:bg-[#f3e8dd]">
          <X size={18} />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

function categoriesOf({ product, update }: EditableCatalogProduct, categories: CategoryRow[]) {
  const ids = productCategoryIds(product, update);
  return categories.filter((category) => ids.includes(category.category_id));
}

export function AdminCatalog({ admin, tab, onShowProducts }: {
  admin: User;
  tab: 'products' | 'categories' | 'pricing';
  onShowProducts: () => void;
}) {
  const [catalog, setCatalog] = useState<CatalogResponse>();
  const [productId, setProductId] = useState('');
  const [creating, setCreating] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [query, setQuery] = useState('');
  const [editingCategory, setEditingCategory] = useState<CategoryRow | 'new'>();
  const [defaultCategory, setDefaultCategory] = useState<string>();
  const categories = catalog?.categories ?? STORE_CATEGORIES;
  const pricing = catalog?.pricing ?? SHEET_PRICE_SETTINGS;
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [draggedPick, setDraggedPick] = useState<string>();
  const [onlyPicks, setOnlyPicks] = useState(false);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const selected = catalog?.products.find(({ product }) => product.product_id === productId);

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/admin/catalog', {
          method: 'POST', signal: abort.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
          body: JSON.stringify({ action: 'list' }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể tải danh mục.');
        if (!abort.signal.aborted) setCatalog(data as CatalogResponse);
      } catch (err) {
        if (!abort.signal.aborted) setError(err instanceof Error ? err.message : 'Không thể tải danh mục.');
      } finally {
        if (!abort.signal.aborted) setBusy(false);
      }
    })();
    return () => abort.abort();
  }, [admin]);

  async function request(update?: ManualProductUpdate | ProductEditorValues) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
        body: JSON.stringify(update === undefined
          ? { action: 'list' }
          : { action: 'save', source: catalog?.source, productId, update }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể tải danh mục.');
      const next = data as CatalogResponse;
      setCatalog(next);
      if (update !== undefined) {
        setProductId('');
        setNotice('Đã cập nhật sản phẩm trên web.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối với server.');
    } finally {
      setBusy(false);
    }
  }

  async function setFeatured(id: string, featured: boolean) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await readProductSource({ action: 'set_featured', productId: id, featured });
      if (data.featured !== featured) throw new Error('Không xác nhận được thay đổi Emlee’s Picks.');
      setCatalog((current) => current && {
        ...current,
        products: current.products.map((item) => item.product.product_id === id
          ? { ...item, product: { ...item.product, is_featured: featured }, update: { ...item.update, is_featured: featured } }
          : item),
      });
      setNotice(featured ? 'Đã đưa món vào Emlee’s Picks.' : 'Đã bỏ món khỏi Emlee’s Picks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được Emlee’s Picks.');
    } finally {
      setBusy(false);
    }
  }

  async function saveStandalone(details: ProductEditorValues, id?: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/admin/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
        body: JSON.stringify({
          action: id ? 'save_manual' : 'create',
          productId: id,
          update: {
            name: details.name,
            brand: details.brand,
            short_description: details.short_description,
            category_id: details.category_id,
            hidden: details.hidden,
            price: (details.variants.find((variant) => variant.is_default) ?? details.variants[0]).price_vnd,
            details,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không thể lưu sản phẩm.');
      setCatalog((previous) => ({
        source: previous?.source === 'google_sheets' ? 'google_sheets' : 'manual',
        categories: previous?.categories ?? STORE_CATEGORIES,
        pricing: previous?.pricing ?? SHEET_PRICE_SETTINGS,
        collections: previous?.collections ?? [],
        products: [...data.products, ...(previous?.source === 'google_sheets'
          ? previous.products.filter((entry) => !entry.manual)
          : [])],
      }));
      setProductId('');
      setCreating(false);
      setNotice(id ? 'Đã cập nhật sản phẩm.' : 'Đã tạo sản phẩm.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối với server.');
    } finally {
      setBusy(false);
    }
  }

  async function persistCategory(name: string, description: string, categoryId?: string): Promise<CategoryRow[]> {
    const response = await fetch('/api/admin/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
      body: JSON.stringify({ action: 'save_category', categoryId, update: { name, description } }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không thể lưu danh mục.');
    const next = data.categories as CategoryRow[];
    setCatalog((previous) => previous && { ...previous, categories: next });
    return next;
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await persistCategory(String(fields.get('name')), String(fields.get('description')),
        editingCategory === 'new' ? undefined : editingCategory?.category_id);
      setEditingCategory(undefined);
      setNotice('Đã lưu danh mục.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kết nối với server.');
    } finally {
      setBusy(false);
    }
  }

  async function savePricing(settings: SellingPriceSettings) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await readProductSource({ action: 'save_price_settings', update: settings });
      setCatalog((previous) => previous && { ...previous, pricing: data.pricing });
      setNotice('Đã lưu cấu hình giá.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu cấu hình giá.');
    } finally {
      setBusy(false);
    }
  }

  async function readProductSource(payload: Record<string, unknown>) {
    const response = await fetch('/api/admin/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không thể đọc thông tin sản phẩm.');
    return data;
  }

  async function readDriveFolder(folderUrl: string): Promise<DriveImportFolder> {
    return await readProductSource({ action: 'list_drive_images', folderUrl });
  }

  async function readDriveProductHtml(folderUrl: string, fileId: string): Promise<string> {
    const data = await readProductSource({ action: 'read_drive_product_html', folderUrl, fileId });
    return data.html;
  }

  async function translateProduct(
    fields: ProductSourceValues, variants: ProductSourceVariant[], options: TranslateOptions = {},
  ): Promise<SourceTranslations | null> {
    const wanted = (key: string) => !options.only || options.only.includes(key);
    const items = [
      ...(Object.keys(productSourceFields) as (keyof typeof productSourceFields)[])
        .flatMap((key) => fields[key] && wanted(key) ? [{ key: key as string, source: fields[key]! }] : []),
      ...variants.flatMap((variant, index) =>
        variant.original && wanted(`variant_${index}`) ? [{ key: `variant_${index}`, source: variant.original }] : []),
    ];
    const result: SourceTranslations = { fields: {}, variantNames: variants.map(() => undefined), uncertain: [], cached: [] };
    const put = (key: string, text: string, uncertain: boolean) => {
      if (key.startsWith('variant_')) result.variantNames[Number(key.slice(8))] = text;
      else result.fields[key as keyof typeof productSourceFields] = text;
      if (uncertain) result.uncertain.push(key);
    };
    const missing = items.filter(({ key, source }) => {
      const hit = options.force ? undefined : readTranslation(key, source);
      if (!hit) return true;
      put(key, hit.text, hit.uncertain);
      result.cached.push(key);
      return false;
    });
    if (!missing.length) return result;

    try {
      const data = await readProductSource({
        action: 'translate_product_details', force: options.force === true, only: missing.map(({ key }) => key),
        fields: Object.fromEntries(missing.filter(({ key }) => !key.startsWith('variant_')).map(({ key, source }) => [key, source])),
        variantNames: variants.map((variant, index) => missing.some(({ key }) => key === `variant_${index}`) ? variant.original : ''),
      });
      const translations = (data.translations ?? {}) as Record<string, string>;
      const doubtful = new Set<string>(Array.isArray(data.uncertain) ? data.uncertain : []);
      const stored: Parameters<typeof writeTranslations>[0] = [];
      for (const { key, source } of missing) {
        const text = translations[key];
        if (typeof text !== 'string' || !text.trim()) continue;
        put(key, text, doubtful.has(key));
        stored.push({ key, source, text, uncertain: doubtful.has(key) });
      }
      writeTranslations(stored);
      if (data.error?.message) result.error = String(data.error.message);
      else if (!stored.length && missing.some(({ source }) => /\p{Script=Han}/u.test(source))) {
        result.error = 'Gemini không trả về bản dịch. Dữ liệu gốc được giữ nguyên.';
      }
      return result;
    } catch (err) {
      return { ...result, error: err instanceof Error ? err.message : 'Không dịch được lúc này. Dữ liệu gốc được giữ nguyên.' };
    }
  }

  async function quickAddCategory(name: string) {
    return (await persistCategory(name, '')).at(-1)!.category_id;
  }

  const [requestedPage, setRequestedPage] = useState(0);
  const pageSize = 20;
  const normalizedQuery = normalizeVietnamese(query.trim());
  const results = (catalog?.products ?? []).filter((item) => {
    const { product, update } = item;
    const searchable = normalizeVietnamese([update.name ?? product.name, update.brand ?? product.brand, product.product_id, product.slug,
      ...(update.variants ?? product.variants).map((variant) => variant.sku)].join(' '));
    const assigned = categoriesOf(item, categories);
    return searchable.includes(normalizedQuery)
      && (!categoryFilter || (categoryFilter === 'none' ? !assigned.length : assigned.some((category) => category.category_id === categoryFilter)))
      && (!statusFilter || Boolean(update.hidden) === (statusFilter === 'hidden'))
      && (!onlyPicks || (update.is_featured ?? product.is_featured))
      && (!onlyIncomplete || !assigned.length || !(update.images ?? product.images).length);
  });

  const orderedPicks = orderPicks((catalog?.products ?? []).filter(({ product, update }) =>
    update.is_featured ?? product.is_featured).sort((a, b) =>
    (a.update.sort_order ?? a.product.sort_order) - (b.update.sort_order ?? b.product.sort_order)),
    catalog?.picksOrder, ({ product }) => product.product_id);

  async function movePick(id: string, target: number) {
    const order = orderedPicks.map(({ product }) => product.product_id);
    const from = order.indexOf(id);
    if (busy || from < 0 || from === target || target < 0 || target >= order.length) return;
    order.splice(from, 1);
    order.splice(target, 0, id);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await readProductSource({ action: 'save_picks_order', order });
      setCatalog((current) => current && { ...current, picksOrder: data.picksOrder });
      setNotice('Đã lưu thứ tự Emlee’s Picks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thứ tự Emlee’s Picks.');
    } finally {
      setBusy(false);
    }
  }

  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(requestedPage, pageCount - 1);
  const pageResults = results.slice(page * pageSize, (page + 1) * pageSize);

  function closeEditor() {
    setCreating(false);
    setDefaultCategory(undefined);
    setProductId('');
    setPreviewing(false);
    setError('');
  }

  const selectedImages = selected?.update.images ?? selected?.product.images ?? [];
  const selectedVariants = selected?.update.variants ?? selected?.product.variants ?? [];
  const editorOpen = creating || !!selected || !!editingCategory;

  return (
    <div className="min-w-0 p-4 sm:p-7 xl:p-10">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">{tab === 'products' ? 'Sản phẩm' : tab === 'categories' ? 'Danh mục' : 'Cấu hình giá'}</h1>
            {catalog && tab === 'products' && <p className="mt-1 text-sm text-[#715648]">{catalog.products.length} sản phẩm trong danh mục</p>}
          </div>
          {catalog && tab !== 'pricing' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="inline-flex items-center gap-2 rounded-lg border border-[#d4bfaf] bg-white px-4 py-2.5 text-sm font-semibold"
                onClick={() => { setEditingCategory('new'); setError(''); setNotice(''); }}>
                <FolderPlus size={17} /> Thêm danh mục
              </button>
              {tab === 'products' && <button type="button" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#7b3d28] px-4 py-2.5 text-sm font-semibold text-white"
                onClick={() => { closeEditor(); setCreating(true); setNotice(''); }}>
                <Plus size={18} /> Thêm sản phẩm
              </button>}
            </div>
          )}
        </header>
        <div className="mb-4 flex justify-end">
          <button type="button" className="rounded-lg border border-[#d4bfaf] bg-[#fffdf9] px-4 py-2 text-sm font-semibold disabled:opacity-50"
            disabled={busy} onClick={() => void request()}>
            {busy ? 'Đang tải…' : 'Tải lại danh mục'}
          </button>
        </div>
        {error && !editorOpen && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
        {catalog && tab === 'pricing' && (
          <PricingSettingsPanel key={JSON.stringify(pricing)} settings={pricing} busy={busy} onSave={(settings) => void savePricing(settings)} />
        )}
        {catalog && tab === 'categories' && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((category) => (
              <section key={category.category_id} className="rounded-xl border border-[#e5d7c9] bg-[#fffdf9] p-4">
                <h2 className="font-bold">{category.name}</h2>
                <p className="mt-1 text-sm text-[#715648]">{catalog.products.filter((item) => categoriesOf(item, categories).some((assigned) => assigned.category_id === category.category_id)).length} sản phẩm</p>
                {category.description && <p className="mt-2 text-sm">{category.description}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="rounded-lg border border-[#dfcbbd] bg-white px-3 py-2 text-xs font-semibold"
                    onClick={() => { setEditingCategory(category); setNotice(''); setError(''); }}>Chỉnh sửa</button>
                  <button type="button" className="rounded-lg border border-[#dfcbbd] bg-white px-3 py-2 text-xs font-semibold"
                    onClick={() => { setCategoryFilter(category.category_id); setQuery(''); setStatusFilter(''); setOnlyPicks(false); setOnlyIncomplete(false); setRequestedPage(0); onShowProducts(); }}>Xem sản phẩm</button>
                  <button type="button" className="rounded-lg bg-[#7b3d28] px-3 py-2 text-xs font-semibold text-white"
                    onClick={() => { closeEditor(); setDefaultCategory(category.category_id); setCreating(true); setNotice(''); }}>Thêm sản phẩm</button>
                </div>
              </section>
            ))}
          </div>
        )}
        {catalog && tab === 'products' && (
          <>
            <div className="mb-4 grid gap-3 rounded-xl border border-[#e5d7c9] bg-[#fffdf9] p-4 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_200px_160px_auto]">
              <label className="relative">
                <Search size={17} className="pointer-events-none absolute left-3 top-2.5 text-[#826455]" />
                <input className={`${inputClass} pl-9`} aria-label="Tìm sản phẩm" placeholder="Tìm tên, mã sản phẩm hoặc SKU"
                  value={query} onChange={(event) => { setQuery(event.target.value); setRequestedPage(0); }} />
              </label>
              <select className={inputClass} aria-label="Lọc danh mục" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setRequestedPage(0); }}>
                <option value="">Tất cả danh mục</option>
                {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.name}</option>)}
                <option value="none">Chưa phân loại</option>
              </select>
              <select className={inputClass} aria-label="Lọc trạng thái" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setRequestedPage(0); }}>
                <option value="">Tất cả trạng thái</option>
                <option value="visible">Đang hiển thị</option>
                <option value="hidden">Đã ẩn</option>
              </select>
              <label className="flex items-center gap-2 whitespace-nowrap px-1 text-sm font-medium">
                <input type="checkbox" checked={onlyPicks} onChange={(event) => { setOnlyPicks(event.target.checked); setRequestedPage(0); }} /> Chỉ xem Emlee’s Picks
              </label>
              <label className="flex items-center gap-2 whitespace-nowrap px-1 text-sm font-medium">
                <input type="checkbox" checked={onlyIncomplete} onChange={(event) => { setOnlyIncomplete(event.target.checked); setRequestedPage(0); }} /> Thiếu ảnh hoặc danh mục
              </label>
            </div>
            {onlyPicks && orderedPicks.length > 1 && (
              <details className="mb-4 rounded-xl border border-[#e5d7c9] bg-white p-4">
                <summary className="cursor-pointer font-semibold">Sắp xếp Emlee’s Picks</summary>
                <p className="my-2 text-sm text-[#775b4b]">Kéo món đến vị trí muốn hiển thị trên web hoặc dùng mũi tên. Thứ tự được lưu sau mỗi lần di chuyển.</p>
                <ol className="divide-y divide-[#e5d7c9]">
                  {orderedPicks.map(({ product, update }, index) => {
                    const id = product.product_id;
                    const name = update.name ?? product.name;
                    return (
                      <li key={id} draggable={!busy} onDragStart={(event) => {
                        event.dataTransfer.setData('text/plain', id);
                        event.dataTransfer.effectAllowed = 'move';
                        setDraggedPick(id);
                      }} onDragEnd={() => setDraggedPick(undefined)} onDragOver={(event) => {
                        if (!draggedPick || busy) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = 'move';
                      }} onDrop={(event) => {
                        if (!draggedPick) return;
                        event.preventDefault();
                        setDraggedPick(undefined);
                        void movePick(draggedPick, index);
                      }} className={`flex items-center gap-2 py-2 text-sm ${draggedPick === id ? 'opacity-50' : ''}`}>
                        <GripVertical size={16} className="shrink-0 cursor-grab" aria-hidden="true" />
                        <span className="min-w-0 flex-1">{index + 1}. {name}{update.hidden ? ' · Đã ẩn' : ''}</span>
                        <button type="button" className={pageButtonClass} aria-label={`Đưa ${name} lên`}
                          disabled={busy || index === 0} onClick={() => void movePick(id, index - 1)}><ChevronUp size={16} /></button>
                        <button type="button" className={pageButtonClass} aria-label={`Đưa ${name} xuống`}
                          disabled={busy || index === orderedPicks.length - 1} onClick={() => void movePick(id, index + 1)}><ChevronDown size={16} /></button>
                      </li>
                    );
                  })}
                </ol>
              </details>
            )}
            <div className="overflow-x-auto rounded-xl border border-[#e5d7c9] bg-white">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#eee1d5] text-xs uppercase tracking-wide text-[#63483a]">
                  <tr>{['Sản phẩm', 'Danh mục', 'Phân loại & giá', 'Trạng thái', 'Thao tác'].map((label) => (
                    <th key={label} scope="col" className="px-4 py-3">{label}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-[#efe5dc]">
                  {pageResults.map((item) => {
                    const { product, update } = item;
                    const name = update.name ?? product.name;
                    const featured = update.is_featured ?? product.is_featured;
                    const variants = update.variants ?? product.variants;
                    const images = update.images ?? product.images;
                    const [min, max] = variants.reduce(
                      ([low, high], variant) => {
                        const price = update.prices?.[variant.variant_id] ?? variant.price_vnd;
                        return [Math.min(low, price), Math.max(high, price)];
                      }, [Infinity, 0]);
                    return (
                      <tr key={product.product_id} className="hover:bg-[#fffaf4]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#f4e7da]">
                              {images[0] && !update.hidden
                                ? <ProductImage src={images[0].url} alt={name} />
                                : <Package className="m-3 text-[#94715c]" size={24} />}
                            </div>
                            <div>
                              <div className="font-bold">{name}</div>
                              <div className="mt-0.5 break-all text-xs text-[#775b4b]">{product.product_id} · {update.brand ?? (product.brand || 'Chưa có thương hiệu')} · {images.length} ảnh</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">{categoriesOf(item, categories).map((category) => category.name).join(', ') || 'Chưa phân loại'}</td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold">{min !== max ? 'Từ ' : ''}{formatVnd(min)}<div className="text-xs font-normal text-[#775b4b]">{variants.length} phân loại</div></td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${update.hidden ? 'bg-[#eee8e3] text-[#63483a]' : 'bg-[#e5efdf] text-[#31512c]'}`}>
                            {update.hidden ? 'Đã ẩn' : 'Đang hiển thị'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button type="button" aria-label={`Emlee’s Picks · ${name}`} aria-pressed={featured} disabled={busy}
                              title={featured ? 'Bỏ khỏi Emlee’s Picks' : 'Đưa vào Emlee’s Picks'}
                              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-2 text-xs font-semibold disabled:opacity-60 ${featured ? 'border-[#c98b96] bg-[#f5d5dc]' : 'border-[#dfcbbd] bg-white'}`}
                              onClick={() => void setFeatured(product.product_id, !featured)}>
                              <Star size={15} fill={featured ? 'currentColor' : 'none'} aria-hidden="true" /> Picks
                            </button>
                            <button type="button" aria-label={`Xem ${name}`} disabled={busy}
                              className="rounded-lg border border-[#dfcbbd] p-2"
                              onClick={() => { setProductId(product.product_id); setPreviewing(true); setNotice(''); setError(''); }}>
                              <Eye size={16} />
                            </button>
                            <button type="button" disabled={busy} className="whitespace-nowrap rounded-lg bg-[#7b3d28] px-3 py-2 text-xs font-semibold text-white"
                              onClick={() => { setProductId(product.product_id); setPreviewing(false); setNotice(''); setError(''); }}>Chỉnh sửa</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!results.length && <tr><td colSpan={5} className="px-4 py-12 text-center text-[#715648]">Không có sản phẩm phù hợp.</td></tr>}
                </tbody>
              </table>
            </div>
            {pageCount > 1 && (
              <nav aria-label="Phân trang sản phẩm quản trị" className="mt-4 flex flex-wrap items-center justify-center gap-3 text-sm">
                <button type="button" className={pageButtonClass} onClick={() => setRequestedPage(page - 1)} disabled={page === 0}>Trang trước</button>
                <span role="status">Trang {page + 1} / {pageCount}</span>
                <button type="button" className={pageButtonClass} onClick={() => setRequestedPage(page + 1)} disabled={page === pageCount - 1}>Trang sau</button>
              </nav>
            )}
          </>
        )}
        {editingCategory && (
          <CatalogDialog title={editingCategory === 'new' ? 'Thêm danh mục' : 'Chỉnh sửa danh mục'} busy={busy}
            onClose={() => { setEditingCategory(undefined); setError(''); }}>
            {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <form className="space-y-4" onSubmit={saveCategory}>
              <fieldset className="space-y-4" disabled={busy}>
                <label className="block space-y-1 text-sm font-semibold">
                  <span>Tên danh mục</span>
                  <input className={inputClass} name="name" required maxLength={100} defaultValue={editingCategory === 'new' ? '' : editingCategory.name} />
                </label>
                <label className="block space-y-1 text-sm font-semibold">
                  <span>Mô tả</span>
                  <textarea className={inputClass} name="description" maxLength={500} rows={3} defaultValue={editingCategory === 'new' ? '' : editingCategory.description} />
                </label>
                <button className="rounded-lg bg-[#7b3d28] px-4 py-2 text-sm font-semibold text-white">Lưu danh mục</button>
              </fieldset>
            </form>
          </CatalogDialog>
        )}
        {(creating || selected) && (
          <CatalogDialog wide={!previewing} title={creating ? 'Thêm sản phẩm' : previewing ? 'Xem sản phẩm' : `Chỉnh sửa: ${selected?.update.name ?? selected?.product.name ?? ''}`}
            busy={busy} onClose={closeEditor}>
            {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {previewing && selected ? (
              <div className="space-y-3">
                {!!selectedImages.length && !selected.update.hidden && (
                  <div className="aspect-video overflow-hidden rounded-xl bg-[#f4e7da]">
                    <ProductImage src={selectedImages[0].url} alt={selected.update.name ?? selected.product.name} className="h-full w-full object-contain" />
                  </div>
                )}
                <h3 className="text-xl font-bold">{selected.update.name ?? selected.product.name}</h3>
                <p>{selected.update.description ?? selected.product.description}</p>
                <ul className="divide-y divide-[#efe5dc]">
                  {selectedVariants.map((variant) => (
                    <li className="flex justify-between gap-3 py-2 text-sm" key={variant.variant_id}>
                      <span>{variant.variant_name}</span>
                      <strong className="whitespace-nowrap">{formatVnd(selected.update.prices?.[variant.variant_id] ?? variant.price_vnd)}</strong>
                    </li>
                  ))}
                </ul>
                <button type="button" className="rounded-lg border border-[#dfcbbd] px-3 py-2 text-sm font-semibold" onClick={() => setPreviewing(false)}>Chỉnh sửa</button>
                {!selected.manual && Object.keys(selected.update).length > 0 && (
                  <button type="button" disabled={busy} className="ml-2 rounded-lg border border-[#dfcbbd] px-3 py-2 text-sm font-semibold"
                    onClick={() => void request({})}>Khôi phục dữ liệu nguồn</button>
                )}
              </div>
            ) : (
              <ProductEditor key={creating ? 'new' : productId} item={creating ? undefined : selected}
                categories={categories} collections={catalog?.collections ?? []} priceSettings={pricing} defaultCategory={defaultCategory} busy={busy}
                onCancel={closeEditor} onAddCategory={quickAddCategory} onReadDrive={readDriveFolder}
                onReadDriveHtml={readDriveProductHtml} onTranslate={translateProduct}
                onSave={(details) => {
                  if (creating || selected?.manual) void saveStandalone(details, creating ? undefined : productId);
                  else void request(details);
                }} />
            )}
          </CatalogDialog>
        )}
    </div>
  );
}
