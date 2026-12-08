import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  DEMO_CATEGORIES,
  DEMO_COLLECTIONS,
  DEMO_IMAGES,
  DEMO_PRODUCTS,
  DEMO_SETTINGS,
  DEMO_VARIANTS,
  EMLEE_SPREADSHEET_ID,
  hydrateCatalog,
} from '../data/demoCatalog';
import {
  OperationType,
  db,
  handleFirestoreError,
  isBootstrapAdminUser,
} from '../firebase';
import type {
  CatalogPayload,
  CategoryRow,
  ImageRow,
  ProductRow,
  VariantRow,
} from '../types/catalog';

export interface FirestoreCategoryDoc {
  category_id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface FirestoreProductDoc {
  product_id: string;
  slug: string;
  name: string;
  brand: string;
  category_id: string;
  collection_ids: string[];
  short_description: string;
  description: string;
  origin: string;
  shelf_life: string;
  storage_note: string;
  badge_text: string;
  image_urls: string[];
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface FirestoreVariantDoc {
  variant_id: string;
  product_id: string;
  variant_name: string;
  flavor: string;
  weight_or_pack: string;
  price_vnd: number;
  compare_at_price_vnd: number;
  sku: string;
  image_index: number;
  in_stock: boolean;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  created_at?: Timestamp;
  updated_at?: Timestamp;
}

export interface AdminCatalogSnapshot {
  categories: FirestoreCategoryDoc[];
  products: FirestoreProductDoc[];
  variants: FirestoreVariantDoc[];
}

export interface CategoryInput {
  category_id?: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

export interface VariantInput {
  variant_id?: string;
  variant_name: string;
  flavor: string;
  weight_or_pack: string;
  price_vnd: number;
  compare_at_price_vnd: number;
  sku: string;
  image_index: number;
  in_stock: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface ProductInput {
  product_id?: string;
  name: string;
  brand: string;
  category_id: string;
  collection_ids: string[];
  short_description: string;
  description: string;
  origin: string;
  shelf_life: string;
  storage_note: string;
  badge_text: string;
  image_urls: string[];
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  variants: VariantInput[];
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

function slugifySafe(raw: string, maxLength: number): string {
  const base = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const trimmed = (base || 'item').slice(0, maxLength).replace(/-+$/g, '');
  return trimmed || 'item';
}

function clampString(raw: string | undefined, maxLength: number): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trim() : trimmed;
}

function clampInt(raw: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.min(max, Math.max(min, Math.round(raw)));
}

function sanitizeImageUrlList(urls: string[]): string[] {
  const cleaned: string[] = [];
  for (const raw of urls) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.length > 1000) continue;
    // Allow same-origin paths (/...) or http(s) URLs; reject data:/javascript: blobs
    const isSafeRelative = trimmed.startsWith('/') && !trimmed.startsWith('//');
    let isSafeHttp = false;
    try {
      const parsed = new URL(trimmed);
      isSafeHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      isSafeHttp = false;
    }
    if (!isSafeRelative && !isSafeHttp) continue;
    if (!cleaned.includes(trimmed)) {
      cleaned.push(trimmed);
    }
    if (cleaned.length >= 10) break;
  }
  return cleaned;
}

function generateDocId(prefix: string, label: string): string {
  const slugPart = slugifySafe(label, 36).replace(/-/g, '_');
  const suffix = Math.random().toString(36).slice(2, 7);
  const candidate = `${prefix}_${slugPart}_${suffix}`.slice(0, 80);
  return VALID_ID_REGEX.test(candidate) ? candidate : `${prefix}_${Date.now().toString(36)}`;
}

function timestampToIso(ts?: Timestamp): string {
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

export function hydrateFirestoreCatalog(snapshot: AdminCatalogSnapshot): CatalogPayload {
  const categories: CategoryRow[] = snapshot.categories
    .map((c) => ({
      category_id: c.category_id,
      slug: c.slug,
      name: c.name,
      description: c.description,
      sort_order: c.sort_order,
      is_active: c.is_active,
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  const products: ProductRow[] = [];
  const images: ImageRow[] = [];
  const imageIdsByProduct = new Map<string, string[]>();

  for (const p of snapshot.products) {
    products.push({
      product_id: p.product_id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      category_id: p.category_id,
      collection_ids: p.collection_ids || [],
      short_description: p.short_description,
      description: p.description || p.short_description,
      origin: p.origin,
      shelf_life: p.shelf_life,
      storage_note: p.storage_note,
      badge_text: p.badge_text || undefined,
      is_featured: p.is_featured,
      is_active: p.is_active,
      sort_order: p.sort_order,
      created_at: timestampToIso(p.created_at),
    });

    const ids: string[] = [];
    (p.image_urls || []).forEach((url, idx) => {
      const imageId = `img_${p.product_id}_${idx}`;
      ids.push(imageId);
      images.push({
        image_id: imageId,
        product_id: p.product_id,
        url,
        alt_text: p.name,
        is_primary: idx === 0,
        sort_order: idx + 1,
      });
    });
    imageIdsByProduct.set(p.product_id, ids);
  }

  const variants: VariantRow[] = snapshot.variants.map((v) => {
    const productImageIds = imageIdsByProduct.get(v.product_id) || [];
    const linkedImageId =
      v.image_index >= 0 && v.image_index < productImageIds.length
        ? productImageIds[v.image_index]
        : undefined;

    return {
      variant_id: v.variant_id,
      product_id: v.product_id,
      variant_name: v.variant_name,
      flavor: v.flavor || undefined,
      weight_or_pack: v.weight_or_pack || undefined,
      price_vnd: v.price_vnd,
      compare_at_price_vnd: v.compare_at_price_vnd > 0 ? v.compare_at_price_vnd : undefined,
      sku: v.sku,
      image_id: linkedImageId,
      in_stock: v.in_stock,
      is_default: v.is_default,
      sort_order: v.sort_order,
    };
  });

  return hydrateCatalog(
    {
      PRODUCTS: products,
      VARIANTS: variants,
      IMAGES: images,
      CATEGORIES: categories,
      COLLECTIONS: DEMO_COLLECTIONS,
      SETTINGS: DEMO_SETTINGS,
    },
    {
      source: 'firestore',
      isDemoData: false,
      spreadsheetId: EMLEE_SPREADSHEET_ID,
      demoNotice: '',
    }
  );
}

/**
 * Verifies whether the signed-in Firebase user is an email-verified admin
 * (either bootstrapped owner email or present in `/admins/{uid}`).
 */
export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrapAdminUser(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/**
 * Subscribes to public active catalog collections (`is_active == true`) for the storefront.
 * Query filters strictly match Firestore `allow list` security rules.
 */
export function subscribePublicCatalog(
  onData: (snapshot: AdminCatalogSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  const categoriesQ = query(
    collection(db, 'categories'),
    where('is_active', '==', true),
    limit(100)
  );
  const productsQ = query(
    collection(db, 'products'),
    where('is_active', '==', true),
    limit(100)
  );
  const variantsQ = query(
    collection(db, 'variants'),
    where('is_active', '==', true),
    limit(300)
  );

  let categories: FirestoreCategoryDoc[] = [];
  let products: FirestoreProductDoc[] = [];
  let variants: FirestoreVariantDoc[] = [];
  let loadedParts = 0;
  let catDone = false;
  let prodDone = false;
  let varDone = false;

  const emitIfReady = () => {
    if (catDone && prodDone && varDone) {
      onData({
        categories: [...categories].sort((a, b) => a.sort_order - b.sort_order),
        products: [...products].sort((a, b) => a.sort_order - b.sort_order),
        variants: [...variants].sort((a, b) => a.sort_order - b.sort_order),
      });
    }
  };

  const unsubCats = onSnapshot(
    categoriesQ,
    (snap) => {
      categories = snap.docs.map((d) => d.data() as FirestoreCategoryDoc);
      if (!catDone) {
        catDone = true;
        loadedParts += 1;
      }
      if (loadedParts >= 3) emitIfReady();
    },
    (err) => {
      onError(err);
    }
  );

  const unsubProds = onSnapshot(
    productsQ,
    (snap) => {
      products = snap.docs.map((d) => d.data() as FirestoreProductDoc);
      if (!prodDone) {
        prodDone = true;
        loadedParts += 1;
      }
      if (loadedParts >= 3) emitIfReady();
    },
    (err) => {
      onError(err);
    }
  );

  const unsubVars = onSnapshot(
    variantsQ,
    (snap) => {
      variants = snap.docs.map((d) => d.data() as FirestoreVariantDoc);
      if (!varDone) {
        varDone = true;
        loadedParts += 1;
      }
      if (loadedParts >= 3) emitIfReady();
    },
    (err) => {
      onError(err);
    }
  );

  return () => {
    unsubCats();
    unsubProds();
    unsubVars();
  };
}

/**
 * Subscribes to ALL categories, products, and variants (including drafts) for authenticated Admins.
 */
export function subscribeAdminCatalog(
  onData: (snapshot: AdminCatalogSnapshot) => void,
  onError: (err: unknown) => void
): () => void {
  const categoriesQ = query(collection(db, 'categories'), limit(100));
  const productsQ = query(collection(db, 'products'), limit(100));
  const variantsQ = query(collection(db, 'variants'), limit(300));

  let categories: FirestoreCategoryDoc[] = [];
  let products: FirestoreProductDoc[] = [];
  let variants: FirestoreVariantDoc[] = [];
  let catDone = false;
  let prodDone = false;
  let varDone = false;

  const emitIfReady = () => {
    if (catDone && prodDone && varDone) {
      onData({
        categories: [...categories].sort((a, b) => a.sort_order - b.sort_order),
        products: [...products].sort((a, b) => a.sort_order - b.sort_order),
        variants: [...variants].sort((a, b) => a.sort_order - b.sort_order),
      });
    }
  };

  const unsubCats = onSnapshot(
    categoriesQ,
    (snap) => {
      categories = snap.docs.map((d) => d.data() as FirestoreCategoryDoc);
      catDone = true;
      emitIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'categories');
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  const unsubProds = onSnapshot(
    productsQ,
    (snap) => {
      products = snap.docs.map((d) => d.data() as FirestoreProductDoc);
      prodDone = true;
      emitIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'products');
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  const unsubVars = onSnapshot(
    variantsQ,
    (snap) => {
      variants = snap.docs.map((d) => d.data() as FirestoreVariantDoc);
      varDone = true;
      emitIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'variants');
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );

  return () => {
    unsubCats();
    unsubProds();
    unsubVars();
  };
}

export async function saveCategory(input: CategoryInput): Promise<string> {
  const isUpdate = Boolean(input.category_id && VALID_ID_REGEX.test(input.category_id));
  const categoryId = isUpdate
    ? input.category_id!
    : generateDocId('cat', input.name);

  const name = clampString(input.name, 100);
  if (!name) {
    throw new Error('Tên danh mục không được để trống.');
  }

  const slug = slugifySafe(name, 120);
  const description = clampString(input.description, 500);
  const sortOrder = clampInt(input.sort_order, 0, 10000, 1);
  const isActive = Boolean(input.is_active);

  const path = `categories/${categoryId}`;
  const docRef = doc(db, 'categories', categoryId);

  try {
    if (isUpdate) {
      await updateDoc(docRef, {
        slug,
        name,
        description,
        sort_order: sortOrder,
        is_active: isActive,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        category_id: categoryId,
        slug,
        name,
        description,
        sort_order: sortOrder,
        is_active: isActive,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    return categoryId;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCategory(categoryId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(categoryId)) {
    throw new Error('Mã danh mục không hợp lệ.');
  }
  const path = `categories/${categoryId}`;
  try {
    const linkedProducts = await getDocs(
      query(collection(db, 'products'), where('category_id', '==', categoryId), limit(1))
    );
    if (!linkedProducts.empty) {
      throw new Error(
        'Danh mục này vẫn còn sản phẩm. Vui lòng chuyển sản phẩm sang danh mục khác trước khi xóa.'
      );
    }
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    if (err instanceof Error && err.message.includes('Danh mục này vẫn còn sản phẩm')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveProductWithVariants(
  input: ProductInput,
  existingVariantsForProduct: FirestoreVariantDoc[] = []
): Promise<string> {
  const isUpdate = Boolean(input.product_id && VALID_ID_REGEX.test(input.product_id));
  const productId = isUpdate
    ? input.product_id!
    : generateDocId('prod', input.name);

  const name = clampString(input.name, 180);
  if (!name) {
    throw new Error('Tên sản phẩm không được để trống.');
  }
  if (!VALID_ID_REGEX.test(input.category_id)) {
    throw new Error('Vui lòng chọn danh mục hợp lệ cho sản phẩm.');
  }
  if (!Array.isArray(input.variants) || input.variants.length === 0) {
    throw new Error('Sản phẩm cần ít nhất 1 phân loại với giá bán hợp lệ (> 0đ).');
  }
  if (input.variants.length > 25) {
    throw new Error('Mỗi sản phẩm hỗ trợ tối đa 25 phân loại.');
  }

  const normalizedVariants = input.variants.map((v, idx) => {
    const variantName = clampString(v.variant_name, 160);
    const priceVnd = clampInt(v.price_vnd, 1, 1_000_000_000, 0);
    if (!variantName || priceVnd <= 0) {
      throw new Error(`Phân loại #${idx + 1} cần có tên phân loại và giá bán lớn hơn 0đ.`);
    }
    const compareAt =
      v.compare_at_price_vnd > priceVnd
        ? clampInt(v.compare_at_price_vnd, 0, 1_000_000_000, 0)
        : 0;
    const variantId =
      v.variant_id && VALID_ID_REGEX.test(v.variant_id)
        ? v.variant_id
        : generateDocId('var', `${productId}_${idx + 1}`);
    const sku = clampString(v.sku || variantId.toUpperCase(), 80);

    return {
      variant_id: variantId,
      isExisting: Boolean(
        v.variant_id && existingVariantsForProduct.some((ev) => ev.variant_id === v.variant_id)
      ),
      variant_name: variantName,
      flavor: clampString(v.flavor, 100),
      weight_or_pack: clampString(v.weight_or_pack, 100),
      price_vnd: priceVnd,
      compare_at_price_vnd: compareAt,
      sku,
      image_index: clampInt(v.image_index, -1, 9, -1),
      in_stock: Boolean(v.in_stock),
      is_default: Boolean(v.is_default),
      sort_order: clampInt(v.sort_order, 0, 10000, idx + 1),
    };
  });

  // Guarantee exactly one default variant
  if (!normalizedVariants.some((v) => v.is_default)) {
    normalizedVariants[0].is_default = true;
  } else {
    let foundFirstDefault = false;
    for (const v of normalizedVariants) {
      if (v.is_default) {
        if (foundFirstDefault) v.is_default = false;
        foundFirstDefault = true;
      }
    }
  }

  const imageUrls = sanitizeImageUrlList(input.image_urls || []);
  const collectionIds = (input.collection_ids || [])
    .map((id) => clampString(id, 80))
    .filter((id) => VALID_ID_REGEX.test(id))
    .slice(0, 10);

  const productSlug = `${slugifySafe(name, 100)}-${slugifySafe(productId, 36)}`.slice(0, 140);
  const productIsActive = Boolean(input.is_active);
  const productRef = doc(db, 'products', productId);

  const batch = writeBatch(db);

  if (isUpdate) {
    batch.update(productRef, {
      slug: productSlug,
      name,
      brand: clampString(input.brand, 120),
      category_id: input.category_id,
      collection_ids: collectionIds,
      short_description: clampString(input.short_description, 500),
      description: clampString(input.description || input.short_description, 2000),
      origin: clampString(input.origin, 120),
      shelf_life: clampString(input.shelf_life, 120),
      storage_note: clampString(input.storage_note, 300),
      badge_text: clampString(input.badge_text, 60),
      image_urls: imageUrls,
      is_featured: Boolean(input.is_featured),
      is_active: productIsActive,
      sort_order: clampInt(input.sort_order, 0, 10000, 1),
      updated_at: serverTimestamp(),
    });
  } else {
    batch.set(productRef, {
      product_id: productId,
      slug: productSlug,
      name,
      brand: clampString(input.brand, 120),
      category_id: input.category_id,
      collection_ids: collectionIds,
      short_description: clampString(input.short_description, 500),
      description: clampString(input.description || input.short_description, 2000),
      origin: clampString(input.origin, 120),
      shelf_life: clampString(input.shelf_life, 120),
      storage_note: clampString(input.storage_note, 300),
      badge_text: clampString(input.badge_text, 60),
      image_urls: imageUrls,
      is_featured: Boolean(input.is_featured),
      is_active: productIsActive,
      sort_order: clampInt(input.sort_order, 0, 10000, 1),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }

  const keptIds = new Set(normalizedVariants.map((v) => v.variant_id));

  for (const existingVar of existingVariantsForProduct) {
    if (!keptIds.has(existingVar.variant_id)) {
      batch.delete(doc(db, 'variants', existingVar.variant_id));
    }
  }

  for (const v of normalizedVariants) {
    const varRef = doc(db, 'variants', v.variant_id);
    const boundedImageIdx =
      v.image_index >= 0 && v.image_index < imageUrls.length ? v.image_index : -1;

    if (v.isExisting) {
      batch.update(varRef, {
        variant_name: v.variant_name,
        flavor: v.flavor,
        weight_or_pack: v.weight_or_pack,
        price_vnd: v.price_vnd,
        compare_at_price_vnd: v.compare_at_price_vnd,
        sku: v.sku,
        image_index: boundedImageIdx,
        in_stock: v.in_stock,
        is_default: v.is_default,
        is_active: productIsActive,
        sort_order: v.sort_order,
        updated_at: serverTimestamp(),
      });
    } else {
      batch.set(varRef, {
        variant_id: v.variant_id,
        product_id: productId,
        variant_name: v.variant_name,
        flavor: v.flavor,
        weight_or_pack: v.weight_or_pack,
        price_vnd: v.price_vnd,
        compare_at_price_vnd: v.compare_at_price_vnd,
        sku: v.sku,
        image_index: boundedImageIdx,
        in_stock: v.in_stock,
        is_default: v.is_default,
        is_active: productIsActive,
        sort_order: v.sort_order,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return productId;
  } catch (err) {
    handleFirestoreError(
      err,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      `products/${productId}`
    );
  }
}

export async function toggleProductVisibility(
  product: FirestoreProductDoc,
  variants: FirestoreVariantDoc[],
  nextActive: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'products', product.product_id), {
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    category_id: product.category_id,
    collection_ids: product.collection_ids,
    short_description: product.short_description,
    description: product.description,
    origin: product.origin,
    shelf_life: product.shelf_life,
    storage_note: product.storage_note,
    badge_text: product.badge_text,
    image_urls: product.image_urls,
    is_featured: product.is_featured,
    is_active: nextActive,
    sort_order: product.sort_order,
    updated_at: serverTimestamp(),
  });

  for (const v of variants) {
    batch.update(doc(db, 'variants', v.variant_id), {
      variant_name: v.variant_name,
      flavor: v.flavor,
      weight_or_pack: v.weight_or_pack,
      price_vnd: v.price_vnd,
      compare_at_price_vnd: v.compare_at_price_vnd,
      sku: v.sku,
      image_index: v.image_index,
      in_stock: v.in_stock,
      is_default: v.is_default,
      is_active: nextActive,
      sort_order: v.sort_order,
      updated_at: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${product.product_id}`);
  }
}

export async function deleteProductWithVariants(productId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(productId)) {
    throw new Error('Mã sản phẩm không hợp lệ.');
  }

  try {
    const varsSnap = await getDocs(
      query(collection(db, 'variants'), where('product_id', '==', productId), limit(50))
    );
    const batch = writeBatch(db);
    varsSnap.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    batch.delete(doc(db, 'products', productId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

/**
 * Explicit one-click user action to import starter categories and products into Firestore
 * (only invoked when admin clicks the import button — never auto-runs on mount).
 */
export async function importStarterCatalogToFirestore(): Promise<{
  categoriesCount: number;
  productsCount: number;
}> {
  const starterCategories = DEMO_CATEGORIES.slice(0, 5);
  const starterProducts = DEMO_PRODUCTS.slice(0, 5);
  const starterProductIds = new Set(starterProducts.map((p) => p.product_id));
  const starterVariants = DEMO_VARIANTS.filter((v) => starterProductIds.has(v.product_id));

  const batch = writeBatch(db);

  for (const cat of starterCategories) {
    batch.set(doc(db, 'categories', cat.category_id), {
      category_id: cat.category_id,
      slug: slugifySafe(cat.slug || cat.name, 120),
      name: clampString(cat.name, 100),
      description: clampString(cat.description, 500),
      sort_order: clampInt(cat.sort_order, 0, 10000, 1),
      is_active: Boolean(cat.is_active),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }

  for (const prod of starterProducts) {
    const prodImages = DEMO_IMAGES.filter((img) => img.product_id === prod.product_id)
      .sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return a.sort_order - b.sort_order;
      })
      .map((img) => img.url)
      .slice(0, 10);

    batch.set(doc(db, 'products', prod.product_id), {
      product_id: prod.product_id,
      slug: slugifySafe(prod.slug || prod.name, 140),
      name: clampString(prod.name, 180),
      brand: clampString(prod.brand, 120),
      category_id: prod.category_id,
      collection_ids: prod.collection_ids.slice(0, 10),
      short_description: clampString(prod.short_description, 500),
      description: clampString(prod.description || prod.short_description, 2000),
      origin: clampString(prod.origin, 120),
      shelf_life: clampString(prod.shelf_life, 120),
      storage_note: clampString(prod.storage_note, 300),
      badge_text: clampString(prod.badge_text, 60),
      image_urls: prodImages,
      is_featured: Boolean(prod.is_featured),
      is_active: Boolean(prod.is_active),
      sort_order: clampInt(prod.sort_order, 0, 10000, 1),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }

  for (const v of starterVariants) {
    const prodImages = DEMO_IMAGES.filter((img) => img.product_id === v.product_id).sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.sort_order - b.sort_order;
    });
    const matchedImageIdx = v.image_id
      ? prodImages.findIndex((img) => img.image_id === v.image_id)
      : -1;

    batch.set(doc(db, 'variants', v.variant_id), {
      variant_id: v.variant_id,
      product_id: v.product_id,
      variant_name: clampString(v.variant_name, 160),
      flavor: clampString(v.flavor, 100),
      weight_or_pack: clampString(v.weight_or_pack, 100),
      price_vnd: clampInt(v.price_vnd, 1, 1_000_000_000, 10000),
      compare_at_price_vnd: clampInt(v.compare_at_price_vnd ?? 0, 0, 1_000_000_000, 0),
      sku: clampString(v.sku || v.variant_id, 80),
      image_index: matchedImageIdx >= 0 && matchedImageIdx <= 9 ? matchedImageIdx : -1,
      in_stock: Boolean(v.in_stock),
      is_default: Boolean(v.is_default),
      is_active: true,
      sort_order: clampInt(v.sort_order, 0, 10000, 1),
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return {
      categoriesCount: starterCategories.length,
      productsCount: starterProducts.length,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'catalog_starter_seed');
  }
}

export async function uploadAdminImageFile(user: User, file: File): Promise<string> {
  const allowedTypes = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
  ]);

  if (!allowedTypes.has(file.type.toLowerCase())) {
    throw new Error('Chỉ hỗ trợ ảnh JPG, PNG, WebP, GIF hoặc AVIF.');
  }
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Kích thước ảnh tối đa là 5 MB.');
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/admin/media/upload', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': file.type,
    },
    body: file,
  });

  const data = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || 'Không thể tải ảnh lên máy chủ.');
  }

  return data.url;
}
