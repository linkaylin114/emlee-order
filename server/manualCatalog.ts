import { productCategoryIds } from '../src/utils/productCategories';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { catalogFilePath } from './catalogFiles';
import { getStoreCategories } from './storeCategoryService';
import { DEMO_IMAGES } from '../src/data/demoCatalog';
import { parseImage, storeEditorImage } from './catalogEditorMedia';
import type { CatalogPayload, CatalogProduct, CollectionRow, ManualProductUpdate, VariantRow } from '../src/types/catalog';

type UpdateStore = Record<string, ManualProductUpdate>;
const storePath = catalogFilePath('.catalog-overrides.json');

function readUpdates(): UpdateStore {
  try {
    return JSON.parse(readFileSync(storePath, 'utf8')) as UpdateStore;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

function productKey(catalog: CatalogPayload, id: string): string {
  return `${catalog.meta.source}:${id}`;
}

export function listEditableProducts(catalog: CatalogPayload) {
  const updates = readUpdates();
  return catalog.products.map((product) => ({
    product,
    update: updates[productKey(catalog, product.product_id)] ?? {},
  }));
}

export function applyProductUpdate(product: CatalogProduct, update: ManualProductUpdate, collections: CollectionRow[]): CatalogProduct {
  const variants = (update.variants ?? product.variants).map((variant) => ({
    ...variant,
    price_vnd: update.prices?.[variant.variant_id] ?? variant.price_vnd,
    in_stock: update.stock?.[variant.variant_id] ?? variant.in_stock,
  }));
  const prices = variants.map((variant) => variant.price_vnd);
  const categoryIds = productCategoryIds(product, update);
  const collectionIds = update.collection_ids ?? product.collection_ids;

  return {
    ...product,
    category_id: categoryIds[0] ?? '',
    category_ids: categoryIds,
    category: update.category_ids === undefined && update.category_id === undefined
      ? product.category : getStoreCategories().find((category) => category.category_id === categoryIds[0]),
    name: update.name ?? product.name,
    brand: update.brand ?? product.brand,
    short_description: update.short_description ?? product.short_description,
    description: update.description ?? product.description,
    origin: update.origin ?? product.origin,
    badge_text: update.badge_text ?? product.badge_text,
    shelf_life: update.shelf_life ?? product.shelf_life,
    storage_note: update.storage_note ?? product.storage_note,
    sort_order: update.sort_order ?? product.sort_order,
    is_featured: update.is_featured ?? product.is_featured,
    collection_ids: collectionIds,
    collections: update.collection_ids === undefined
      ? product.collections
      : collections.filter((item) => collectionIds.includes(item.collection_id)),
    images: update.images ?? product.images,
    hasStock: variants.some((variant) => variant.in_stock),
    variants,
    defaultVariant: variants.find((v) => v.is_default && v.in_stock) ?? variants.find((v) => v.in_stock) ?? variants[0],
    minPriceVnd: Math.min(...prices),
    maxPriceVnd: Math.max(...prices),
  };
}

export function applyManualUpdates(catalog: CatalogPayload): CatalogPayload {
  return {
    ...catalog,
    products: listEditableProducts(catalog)
      .filter(({ update }) => !update.hidden)
      .map(({ product, update }) => applyProductUpdate(product, update, catalog.collections)),
  };
}

const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(value);

function safeImageUrl(url: string, product: CatalogProduct): boolean {
  if (product.images.some((image) => image.url === url) || DEMO_IMAGES.some((image) => image.url === url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

function parseVariants(value: unknown, productId: string, imageIds: Set<string>): VariantRow[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 100) return null;
  const ids = new Set<string>();
  const variants: VariantRow[] = [];

  for (const [index, row] of value.entries()) {
    if (!row || typeof row !== 'object') return null;
    const { variant_id, variant_name, sku, flavor, weight_or_pack, in_stock, is_default,
      price_vnd, compare_at_price_vnd, image_id } = row;
    if (!validId(variant_id) || ids.has(variant_id) || typeof variant_name !== 'string' ||
        !variant_name.trim() || variant_name.length > 200 || typeof sku !== 'string' || sku.length > 100 ||
        typeof in_stock !== 'boolean' || typeof is_default !== 'boolean' ||
        typeof price_vnd !== 'number' || !Number.isSafeInteger(price_vnd) || price_vnd <= 0 ||
        (compare_at_price_vnd !== undefined && (!Number.isSafeInteger(compare_at_price_vnd) || compare_at_price_vnd <= 0)) ||
        (flavor !== undefined && (typeof flavor !== 'string' || flavor.length > 120)) ||
        (weight_or_pack !== undefined && (typeof weight_or_pack !== 'string' || weight_or_pack.length > 120)) ||
        (image_id !== undefined && !imageIds.has(image_id))) return null;
    ids.add(variant_id);
    variants.push({
      variant_id, product_id: productId, variant_name: variant_name.trim(),
      sku: sku.trim() || variant_id, flavor: flavor?.trim(), weight_or_pack: weight_or_pack?.trim(),
      in_stock, is_default, price_vnd, compare_at_price_vnd, image_id, sort_order: index + 1,
    });
  }
  if (variants.filter((variant) => variant.is_default).length !== 1) return null;
  return variants;
}

export function validateManualUpdate(product: CatalogProduct, input: unknown, collections: CollectionRow[] = [], previous: ManualProductUpdate = {}): ManualProductUpdate | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const update: ManualProductUpdate = {};

  for (const [key, limit] of [['name', 200], ['brand', 100], ['short_description', 1000], ['description', 2000], ['origin', 100], ['badge_text', 100], ['shelf_life', 200], ['storage_note', 300]] as const) {
    const value = raw[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || value.length > limit || (key === 'name' && !value.trim())) return null;
    update[key] = value.trim();
  }

  if (raw.category_ids !== undefined) {
    const known = new Set(getStoreCategories().map((category) => category.category_id));
    if (!Array.isArray(raw.category_ids) || raw.category_ids.length > known.size ||
      !raw.category_ids.every((id) => typeof id === 'string' && known.has(id)) ||
      new Set(raw.category_ids).size !== raw.category_ids.length) return null;
    update.category_ids = raw.category_ids;
    update.category_id = raw.category_ids[0] ?? '';
  } else if (raw.category_id !== undefined) {
    if (typeof raw.category_id !== 'string' || (raw.category_id && !getStoreCategories().some((category) => category.category_id === raw.category_id))) return null;
    update.category_id = raw.category_id;
  }

  if (raw.hidden !== undefined) {
    if (typeof raw.hidden !== 'boolean') return null;
    if (raw.hidden) update.hidden = true;
  }

  if (raw.prices !== undefined) {
    if (!raw.prices || typeof raw.prices !== 'object' || Array.isArray(raw.prices)) return null;
    const prices: [string, number][] = [];
    for (const [id, value] of Object.entries(raw.prices)) {
      if (!product.variants.some((variant) => variant.variant_id === id)) return null;
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) return null;
      prices.push([id, value]);
    }
    if (prices.length) update.prices = Object.fromEntries(prices);
  }

  if (raw.stock !== undefined) {
    if (!raw.stock || typeof raw.stock !== 'object' || Array.isArray(raw.stock)) return null;
    const stock: [string, boolean][] = [];
    for (const [id, value] of Object.entries(raw.stock)) {
      if (typeof value !== 'boolean' || !product.variants.some((variant) => variant.variant_id === id)) return null;
      stock.push([id, value]);
    }
    if (stock.length) update.stock = Object.fromEntries(stock);
  }

  if (raw.sort_order !== undefined) {
    if (!Number.isSafeInteger(raw.sort_order) || Number(raw.sort_order) < 0) return null;
    update.sort_order = Number(raw.sort_order);
  }
  if (raw.is_featured !== undefined) {
    if (typeof raw.is_featured !== 'boolean') return null;
    update.is_featured = raw.is_featured;
  }
  if (raw.collection_ids !== undefined) {
    if (!Array.isArray(raw.collection_ids) ||
        !raw.collection_ids.every((id) => collections.some((collection) => collection.collection_id === id))) return null;
    update.collection_ids = [...new Set(raw.collection_ids)];
  }

  const imageIds = new Set<string>();
  const uploads = new Map<string, NonNullable<ReturnType<typeof parseImage>>>();
  if (raw.images !== undefined) {
    if (!Array.isArray(raw.images) || raw.images.length > Math.max(10, product.images.length, previous.images?.length ?? 0)) return null;
    const current = applyProductUpdate(product, previous, collections);
    update.images = [];
    for (const [index, image] of raw.images.entries()) {
      if (!image || !validId(image.image_id) || imageIds.has(image.image_id) ||
          typeof image.url !== 'string' || image.url.length > 2000) return null;
      if (image.data !== undefined) {
        const parsed = parseImage(image.data);
        if (!parsed) return null;
        uploads.set(image.image_id, parsed);
      } else if (!safeImageUrl(image.url, current)) return null;
      imageIds.add(image.image_id);
      update.images.push({
        image_id: image.image_id, product_id: product.product_id, url: image.url,
        alt_text: update.name ?? product.name, is_primary: index === 0, sort_order: index + 1,
      });
    }
  }
  if (raw.variants !== undefined) {
    const availableImages = update.images ? imageIds : new Set((previous.images ?? product.images).map((image) => image.image_id));
    const variants = parseVariants(raw.variants, product.product_id, availableImages);
    if (!variants) return null;
    update.variants = variants;
  }
  for (const image of update.images ?? []) {
    const upload = uploads.get(image.image_id);
    if (upload) image.url = storeEditorImage(upload);
  }
  return update;
}

export function saveManualUpdate(catalog: CatalogPayload, id: string, update: ManualProductUpdate): void {
  const updates = readUpdates();
  const key = productKey(catalog, id);
  if (Object.keys(update).length) updates[key] = update;
  else delete updates[key];

  const pendingPath = `${storePath}.tmp`;
  writeFileSync(pendingPath, JSON.stringify(updates, null, 2) + '\n', { mode: 0o600 });
  renameSync(pendingPath, storePath);
}
