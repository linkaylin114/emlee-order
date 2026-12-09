import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const PROJECT_ID = 'emlee-order-2027';
const database = `projects/${PROJECT_ID}/databases/(default)`;
const endpoint = `https://firestore.googleapis.com/v1/${database}/documents`;

function value(data) {
  if (data === null) return { nullValue: null };
  if (typeof data === 'string') return { stringValue: data };
  if (typeof data === 'boolean') return { booleanValue: data };
  if (Number.isSafeInteger(data)) return { integerValue: String(data) };
  if (Array.isArray(data)) return { arrayValue: { values: data.map(value) } };
  throw new Error('Unsupported catalog field type.');
}

function document(collection, id, fields) {
  if (typeof id !== 'string' || !id || id.includes('/') || id === '.' || id === '..') {
    throw new Error(`Invalid ID in ${collection}.`);
  }
  return {
    path: `${collection}/${encodeURIComponent(id)}`,
    name: `${database}/documents/${collection}/${id}`,
    fields: Object.fromEntries(Object.entries(fields).map(([key, data]) => [key, value(data)])),
  };
}

function buildDocuments(catalog) {
  const categories = catalog.categories.map((row) => document('categories', row.category_id, {
    category_id: row.category_id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    sort_order: row.sort_order,
    is_active: row.is_active,
  }));
  const knownCategories = new Set(catalog.categories.map((row) => row.category_id));
  const products = [];
  const variants = [];
  for (const row of catalog.products) {
    if (!row.variants.length || (row.category_id && !knownCategories.has(row.category_id))) {
      throw new Error(`Product ${row.product_id} has no SKU or references an unknown category.`);
    }
    products.push(document('products', row.product_id, {
      product_id: row.product_id,
      slug: row.slug,
      name: row.name,
      brand: row.brand,
      category_id: row.category_id,
      collection_ids: row.collection_ids,
      short_description: row.short_description,
      description: row.description,
      origin: row.origin,
      shelf_life: row.shelf_life,
      storage_note: row.storage_note,
      badge_text: row.badge_text ?? '',
      image_urls: row.images.map((image) => {
        if (!image.url.startsWith('/api/catalog/published-image/') && !image.url.startsWith('https://')) {
          throw new Error(`Image for ${row.product_id} must be packaged with the web or use HTTPS.`);
        }
        return image.url;
      }),
      is_featured: row.is_featured,
      is_active: row.is_active,
      sort_order: row.sort_order,
    }));
    for (const sku of row.variants) {
      const imageIndex = sku.image_id ? row.images.findIndex((image) => image.image_id === sku.image_id) : -1;
      if (sku.image_id && imageIndex === -1) {
        throw new Error(`SKU ${sku.variant_id} references an unknown image.`);
      }
      variants.push(document('variants', sku.variant_id, {
        variant_id: sku.variant_id,
        product_id: row.product_id,
        variant_name: sku.variant_name,
        flavor: sku.flavor ?? '',
        weight_or_pack: sku.weight_or_pack ?? '',
        price_vnd: sku.price_vnd,
        compare_at_price_vnd: sku.compare_at_price_vnd ?? 0,
        sku: sku.sku,
        image_index: imageIndex,
        in_stock: sku.in_stock,
        is_default: sku.is_default,
        is_active: true,
        sort_order: sku.sort_order,
      }));
    }
  }
  return [...categories, ...products, ...variants];
}

const [snapshotPath, mode] = process.argv.slice(2);
if (!snapshotPath || (mode !== undefined && mode !== '--apply')) {
  throw new Error('Usage: node scripts/import-firestore-catalog.mjs SNAPSHOT.json [--apply]');
}
const data = JSON.parse(readFileSync(snapshotPath, 'utf8'));
if (data.destination !== PROJECT_ID) throw new Error('Snapshot destination does not match the Firebase project.');
const catalog = data.catalog;
const docs = buildDocuments(catalog);
if (!catalog.products.length || new Set(docs.map((doc) => doc.name)).size !== docs.length || docs.length > 500) {
  throw new Error('Catalog is empty, has duplicate document IDs, or exceeds one atomic import batch.');
}
const summary = {
  project: PROJECT_ID,
  categories: catalog.categories.length,
  products: catalog.products.length,
  variants: catalog.products.flatMap((product) => product.variants).length,
  images: catalog.products.flatMap((product) => product.images).length,
};

if (mode !== '--apply') {
  console.log(JSON.stringify({ mode: 'dry-run', ...summary }));
  process.exit(0);
}

const credential = execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
if (!credential) throw new Error('Google Cloud application default credentials are missing.');
const headers = { Authorization: `Bearer ${credential}`, 'Content-Type': 'application/json' };

async function readDocument(entry) {
  const response = await fetch(`${endpoint}/${entry.path}`, { headers, signal: AbortSignal.timeout(20_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Firestore read failed with HTTP ${response.status}.`);
  return (await response.json()).fields;
}

function matches(actual, expected) {
  return actual && Object.entries(expected).every(([key, field]) => {
    if (field.arrayValue?.values?.length === 0 && actual[key]?.arrayValue) {
      return !(actual[key].arrayValue.values?.length);
    }
    return isDeepStrictEqual(actual[key], field);
  });
}

const existing = await Promise.all(docs.map(readDocument));
const pending = docs.filter((entry, index) => {
  if (existing[index] === null) return true;
  if (!matches(existing[index], entry.fields)) throw new Error(`Existing data differs at ${entry.path}. Import canceled.`);
  return false;
});
if (pending.length) {
  const response = await fetch(`${endpoint}:commit`, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      writes: pending.map(({ name, fields }) => ({
        update: { name, fields },
        currentDocument: { exists: false },
        updateTransforms: ['created_at', 'updated_at'].map((fieldPath) => ({
          fieldPath, setToServerValue: 'REQUEST_TIME',
        })),
      })),
    }),
  });
  if (!response.ok) throw new Error(`Firestore commit failed with HTTP ${response.status}.`);
}
const verified = await Promise.all(docs.map(readDocument));
if (!docs.every((entry, index) => matches(verified[index], entry.fields))) {
  throw new Error('Firestore readback did not match the migration snapshot.');
}
console.log(JSON.stringify({ mode: 'verified', created: pending.length, ...summary }));
