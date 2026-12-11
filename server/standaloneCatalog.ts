import { parseImage } from './catalogEditorMedia';
import { applyProductUpdate, listEditableProducts, saveManualUpdate, validateManualUpdate } from './manualCatalog';
import { getStoreCategories } from './storeCategoryService';
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { catalogFilePath } from './catalogFiles';
import { getDemoCatalogPayload } from '../src/data/demoCatalog';
import type { CatalogPayload, CatalogProduct, CollectionRow, ManualProductUpdate } from '../src/types/catalog';

interface StandaloneProduct {
  id: string;
  name: string;
  brand: string;
  short_description: string;
  category_id?: string;
  price: number;
  hidden: boolean;
  update?: ManualProductUpdate;
  createdAt: string;
  image?: { mime: string; base64: string };
}

const storePath = catalogFilePath('.catalog-standalone.json');

function readProducts(): StandaloneProduct[] {
  try {
    return JSON.parse(readFileSync(storePath, 'utf8')) as StandaloneProduct[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

function toCatalogProduct(record: StandaloneProduct, categories: ReturnType<typeof getStoreCategories>): CatalogProduct {
  const { id, name, brand, short_description, price, hidden, createdAt, image } = record;
  const variant = {
    variant_id: id,
    product_id: id,
    variant_name: 'Mặc định',
    price_vnd: price,
    sku: id,
    in_stock: true,
    is_default: true,
    sort_order: 0,
  };
  return {
    product_id: id,
    slug: id,
    name,
    brand,
    short_description,
    description: '',
    category_id: record.category_id ?? '',
    category: categories.find((category) => category.category_id === record.category_id),
    collection_ids: [],
    origin: '',
    shelf_life: '',
    storage_note: '',
    is_featured: false,
    is_active: !hidden,
    sort_order: 0,
    created_at: createdAt,
    collections: [],
    variants: [variant],
    defaultVariant: variant,
    minPriceVnd: price,
    maxPriceVnd: price,
    hasStock: true,
    images: image ? [{
      image_id: id, product_id: id, url: `/api/catalog/manual-image/${id}`,
      alt_text: name, is_primary: true, sort_order: 0,
    }] : [],
  };
}

export function listStandaloneProducts(collections: CollectionRow[] = getDemoCatalogPayload().collections) {
  const categories = getStoreCategories();
  return readProducts().map((record) => ({
    product: applyProductUpdate(toCatalogProduct(record, categories), record.update ?? {}, collections),
    update: { hidden: record.hidden },
    manual: true,
  }));
}

export function attachStandaloneCatalog(catalog: CatalogPayload): CatalogPayload {
  const manual = listStandaloneProducts(catalog.collections);
  if (!manual.length) return catalog;

  const products = manual.filter(({ product }) => product.is_active).map(({ product }) => product);
  if (catalog.meta.source === 'google_sheets') {
    return { ...catalog, products: [...products, ...catalog.products] };
  }
  return {
    ...catalog,
    categories: getStoreCategories(),
    products,
    meta: { ...catalog.meta, source: 'manual', isDemoData: false, demoNotice: '' },
  };
}

export function getStandaloneFallback(): CatalogPayload | undefined {
  const catalog = attachStandaloneCatalog(getDemoCatalogPayload());
  return catalog.meta.source === 'manual' ? catalog : undefined;
}

export function readStandaloneImage(id: string) {
  return readProducts().find((record) => record.id === id && !record.hidden)?.image;
}

function writeProducts(records: StandaloneProduct[]) {
  writeFileSync(`${storePath}.tmp`, JSON.stringify(records), { mode: 0o600 });
  renameSync(`${storePath}.tmp`, storePath);
}

export function saveProductFeatured(catalog: CatalogPayload | undefined, id: string, featured: boolean): boolean {
  const records = readProducts();
  const manual = records.find((record) => record.id === id);
  if (manual) {
    manual.update = { ...manual.update, is_featured: featured };
    writeProducts(records);
    return true;
  }
  if (!catalog) return false;
  const entry = listEditableProducts(catalog).find(({ product }) => product.product_id === id);
  if (!entry) return false;
  saveManualUpdate(catalog, id, { ...entry.update, is_featured: featured });
  return true;
}

export function saveStandaloneProduct(id: string | undefined, input: unknown, collections: CollectionRow[] = getDemoCatalogPayload().collections): string | null {
  if (!input || typeof input !== 'object') return null;
  const { name, brand, short_description, price, hidden, imageData, removeImage, category_id, details } = input as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim() || name.length > 200 ||
    typeof brand !== 'string' || brand.length > 100 ||
    typeof short_description !== 'string' || short_description.length > 1000 ||
    typeof price !== 'number' || !Number.isSafeInteger(price) || price <= 0 ||
    typeof hidden !== 'boolean' ||
    (category_id !== undefined && category_id !== '' && !getStoreCategories().some((category) => category.category_id === category_id))) return null;

  const image = imageData === undefined ? undefined : parseImage(imageData);
  if (image === null) return null;

  const records = readProducts();
  const existing = records.find((record) => record.id === id);
  if (id !== undefined && !existing) return null;

  const record: StandaloneProduct = {
    id: existing?.id ?? `manual-${randomUUID()}`,
    name: name.trim(),
    brand: brand.trim(),
    short_description: short_description.trim(),
    category_id: typeof category_id === 'string' ? category_id : existing?.category_id,
    price,
    hidden,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    image: image ?? (removeImage === true ? undefined : existing?.image),
  };

  if (details !== undefined) {
    const product = toCatalogProduct(record, getStoreCategories());
    const previous = existing ? applyProductUpdate(toCatalogProduct(existing, getStoreCategories()), existing.update ?? {}, collections) : product;
    const validated = validateManualUpdate(previous, details, collections);
    if (!validated) return null;
    record.update = validated;
  } else {
    record.update = existing?.update;
  }

  const next = existing
    ? records.map((item) => item.id === record.id ? record : item)
    : [record, ...records];
  writeProducts(next);
  return record.id;
}
