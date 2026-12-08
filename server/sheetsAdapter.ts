import type {
  CategoryRow,
  CollectionRow,
  ImageRow,
  ProductRow,
  RawSheetTables,
  VariantRow,
} from '../src/types/catalog';
import {
  DEMO_CATEGORIES,
  DEMO_COLLECTIONS,
  DEMO_IMAGES,
  DEMO_PRODUCTS,
  DEMO_SETTINGS,
  DEMO_VARIANTS,
  EMLEE_SPREADSHEET_ID,
} from '../src/data/demoCatalog';
import {
  CatalogLiveUnavailableError,
  getActivePreviewSource,
  getValidLiveAccessToken,
  markLiveSessionUnavailable,
} from './googleOAuth';
import { isValidDriveFileIdFormat } from './driveMediaService';

/**
 * Emlee Order — Google Sheets Read-Only Catalog Adapter
 *
 * Security & privacy boundaries:
 * - Reads ONLY the fixed Product Master spreadsheet ID (1q2gWoyGQiAtSlpmAFRw3V_g82SvUtjnSJYQpPAZVWgc).
 * - Fetches ONLY PRODUCTS, VARIANTS, and IMAGES (NEVER fetches ORDERS / ORDER_ITEMS or customer data).
 * - Reads ONLY allowlisted public catalog headers; excludes CNY prices, source HTML, internal notes,
 *   and all private/customer fields.
 * - Filters strictly for PRODUCTS.[Đăng bán] === TRUE, VARIANTS.[Đăng bán] === TRUE, positive VND,
 *   and IMAGES.[Dùng trên web] === TRUE for eligible products.
 * - Exposes ONLY same-origin `/api/catalog/media/:productId/:index` URLs to the frontend;
 *   Drive file IDs and Drive URLs are kept strictly server-side in memory.
 */

export const FIXED_PRODUCT_MASTER_SPREADSHEET_ID = EMLEE_SPREADSHEET_ID;

export const LIVE_CATALOG_TABS = ['PRODUCTS', 'VARIANTS', 'IMAGES'] as const;

export const SHEET_TABS = [
  'PRODUCTS',
  'VARIANTS',
  'IMAGES',
  'CATEGORIES',
  'COLLECTIONS',
  'SETTINGS',
] as const;

export type SheetTabName = (typeof SHEET_TABS)[number];

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SHEETS_FETCH_TIMEOUT_MS = 10_000;

// Allowlisted Vietnamese headers in Product Master
const PRODUCT_HEADERS = {
  productId: 'ID sản phẩm',
  name: 'Tên tiếng Việt',
  brand: 'Thương hiệu',
  category: 'Danh mục',
  collection: 'Bộ sưu tập',
  published: 'Đăng bán',
  shortDescription: 'Mô tả ngắn',
} as const;

const VARIANT_HEADERS = {
  skuId: 'ID SKU',
  productId: 'ID sản phẩm',
  variantName: 'Phân loại tiếng Việt',
  priceVnd: 'Giá bán (VNĐ)',
  published: 'Đăng bán',
} as const;

const IMAGE_HEADERS = {
  productId: 'ID sản phẩm',
  skuId: 'ID SKU',
  useOnWeb: 'Dùng trên web',
  sortOrder: 'Thứ tự',
  driveFileId: 'ID tệp Drive',
  driveUrl: 'Ảnh trên Drive',
} as const;

export type ServerDriveMediaMap = Map<string, Map<number, string>>;

export interface LiveCatalogValidationResult {
  tables: RawSheetTables;
  driveMediaByProduct: ServerDriveMediaMap;
  publishedProductsCount: number;
  publishedVariantsCount: number;
  publishedImagesCount: number;
}

function normalizeHeaderKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function sanitizePlainText(raw: unknown, maxLength = 500): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw)
    .normalize('NFC')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return str.length > maxLength ? str.slice(0, maxLength).trim() : str;
}

function slugifyVietnamese(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'item'
  );
}

/**
 * Strict TRUE check for boolean sheet columns ("Đăng bán", "Dùng trên web").
 * Only boolean true or case-insensitive string "TRUE" passes.
 */
function isPublishedTrue(raw: unknown): boolean {
  if (raw === true) return true;
  if (typeof raw === 'string') {
    return raw.trim().toUpperCase() === 'TRUE';
  }
  return false;
}

function parseImageSortOrder(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return Number.POSITIVE_INFINITY;
}

function extractDriveFileIdFromCell(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isValidDriveFileIdFormat(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isGoogleHost =
      host === 'drive.google.com' ||
      host === 'docs.google.com' ||
      host.endsWith('.googleusercontent.com');
    if (!isGoogleHost) return null;

    const pathMatch = parsed.pathname.match(/\/d\/([A-Za-z0-9_-]{10,128})(?:\/|$)/);
    if (pathMatch && isValidDriveFileIdFormat(pathMatch[1])) {
      return pathMatch[1];
    }

    const queryId = parsed.searchParams.get('id');
    if (queryId && isValidDriveFileIdFormat(queryId.trim())) {
      return queryId.trim();
    }
  } catch {
    // Fall through to regex fallback for partial Drive strings
  }

  const fallbackMatch =
    trimmed.match(/\/d\/([A-Za-z0-9_-]{10,128})/) ||
    trimmed.match(/[?&]id=([A-Za-z0-9_-]{10,128})/);
  if (fallbackMatch && isValidDriveFileIdFormat(fallbackMatch[1])) {
    return fallbackMatch[1];
  }

  return null;
}

function resolveDriveFileId(rawFileIdCell: unknown, rawDriveUrlCell: unknown): string | null {
  return (
    extractDriveFileIdFromCell(rawFileIdCell) || extractDriveFileIdFromCell(rawDriveUrlCell)
  );
}

/**
 * Parses actual positive VND price from a spreadsheet cell.
 * Rejects zero, negative numbers, formulas/errors, CNY text, or non-numeric strings.
 */
function parsePositiveVnd(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const rounded = Math.round(raw);
    return rounded > 0 ? rounded : null;
  }

  if (typeof raw !== 'string') return null;

  const trimmed = raw.normalize('NFC').trim();
  if (!trimmed || trimmed.startsWith('-')) return null;

  // Strip optional trailing VND/đ/₫ unit only (never strip CNY/¥/RMB)
  const withoutUnit = trimmed.replace(/\s*(vnđ|vnd|đ|₫)$/i, '').trim();
  if (!withoutUnit) return null;

  // Reject any unexpected letters or symbols
  if (!/^[0-9.,\s]+$/.test(withoutUnit)) return null;

  const compact = withoutUnit.replace(/\s+/g, '');

  // Handle plain integer ("285000")
  if (/^\d+$/.test(compact)) {
    const val = Number(compact);
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }

  // Handle thousands separators like "285.000" / "1.250.000" or "285,000"
  if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) {
    const val = Number(compact.replace(/[.,]/g, ''));
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }

  // Handle decimal format like "285000.00" or "285,000.00"
  if (/^\d{1,3}(,\d{3})*(\.\d{1,2})?$/.test(compact) || /^\d+(\.\d{1,2})?$/.test(compact)) {
    const val = Number(compact.replace(/,/g, ''));
    return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
  }

  return null;
}

function buildHeaderIndexMap(headerRow: unknown[]): Map<string, number> {
  const map = new Map<string, number>();
  headerRow.forEach((cell, index) => {
    const key = normalizeHeaderKey(cell);
    if (key && !map.has(key)) {
      map.set(key, index);
    }
  });
  return map;
}

function getCell(row: unknown[], index: number | undefined): unknown {
  if (index === undefined || index < 0 || index >= row.length) return undefined;
  return row[index];
}

interface BatchGetResponse {
  spreadsheetId?: string;
  valueRanges?: Array<{
    range?: string;
    values?: unknown[][];
  }>;
}

async function fetchProductMasterBatch(accessToken: string): Promise<{
  status: number;
  ok: boolean;
  data: BatchGetResponse | null;
}> {
  const params = new URLSearchParams({
    valueRenderOption: 'UNFORMATTED_VALUE',
    majorDimension: 'ROWS',
  });
  // Strictly fetch ONLY PRODUCTS, VARIANTS, and IMAGES!A1:J from the fixed Product Master spreadsheet
  params.append('ranges', 'PRODUCTS!A1:ZZ');
  params.append('ranges', 'VARIANTS!A1:ZZ');
  params.append('ranges', 'IMAGES!A1:J');

  const url = `${SHEETS_API_BASE}/${FIXED_PRODUCT_MASTER_SPREADSHEET_ID}/values:batchGet?${params.toString()}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(SHEETS_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new CatalogLiveUnavailableError(
      'Không thể kết nối Google Sheets lúc này. Danh mục trực tiếp tạm thời không khả dụng.',
      { code: 'SHEETS_NETWORK_ERROR', reauthorizationRequired: false }
    );
  }

  let data: BatchGetResponse | null = null;
  try {
    data = (await response.json()) as BatchGetResponse;
  } catch {
    data = null;
  }

  return { status: response.status, ok: response.ok, data };
}

/**
 * Pure mapper converting raw PRODUCTS, VARIANTS, and IMAGES value arrays into safe public
 * RawSheetTables plus a strictly server-only Drive file ID lookup map.
 * Reads ONLY allowlisted headers and never puts Drive IDs or Drive URLs into RawSheetTables.
 */
export function mapProductMasterRangesToTables(
  productRowsRaw: unknown[][],
  variantRowsRaw: unknown[][],
  imageRowsRaw: unknown[][] = []
): LiveCatalogValidationResult {
  if (!Array.isArray(productRowsRaw) || productRowsRaw.length === 0) {
    throw new Error('MISSING_PRODUCTS_HEADER');
  }
  if (!Array.isArray(variantRowsRaw) || variantRowsRaw.length === 0) {
    throw new Error('MISSING_VARIANTS_HEADER');
  }

  const pIdx = buildHeaderIndexMap(productRowsRaw[0] || []);
  const vIdx = buildHeaderIndexMap(variantRowsRaw[0] || []);

  const pIdCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.productId));
  const pNameCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.name));
  const pBrandCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.brand));
  const pCatCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.category));
  const pColCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.collection));
  const pPubCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.published));
  const pDescCol = pIdx.get(normalizeHeaderKey(PRODUCT_HEADERS.shortDescription));

  if (pIdCol === undefined || pNameCol === undefined || pPubCol === undefined) {
    throw new Error('INVALID_PRODUCTS_SCHEMA');
  }

  const vSkuCol = vIdx.get(normalizeHeaderKey(VARIANT_HEADERS.skuId));
  const vProdIdCol = vIdx.get(normalizeHeaderKey(VARIANT_HEADERS.productId));
  const vNameCol = vIdx.get(normalizeHeaderKey(VARIANT_HEADERS.variantName));
  const vPriceCol = vIdx.get(normalizeHeaderKey(VARIANT_HEADERS.priceVnd));
  const vPubCol = vIdx.get(normalizeHeaderKey(VARIANT_HEADERS.published));

  if (
    vSkuCol === undefined ||
    vProdIdCol === undefined ||
    vNameCol === undefined ||
    vPriceCol === undefined ||
    vPubCol === undefined
  ) {
    throw new Error('INVALID_VARIANTS_SCHEMA');
  }

  // Step 1: Parse published PRODUCTS rows (Đăng bán === TRUE)
  const publishedProductsById = new Map<string, ProductRow>();
  const productCategoryLabels = new Map<string, { id: string; name: string }>();
  const productCollectionLabels = new Map<string, Array<{ id: string; name: string }>>();

  for (let i = 1; i < productRowsRaw.length; i += 1) {
    const row = productRowsRaw[i];
    if (!Array.isArray(row)) continue;

    if (!isPublishedTrue(getCell(row, pPubCol))) continue;

    const productId = sanitizePlainText(getCell(row, pIdCol), 80);
    const name = sanitizePlainText(getCell(row, pNameCol), 180);
    if (!productId || !name || publishedProductsById.has(productId)) continue;

    const brand = sanitizePlainText(getCell(row, pBrandCol), 120);
    const categoryName = sanitizePlainText(getCell(row, pCatCol), 100);
    const rawCollections = sanitizePlainText(getCell(row, pColCol), 240);
    const shortDescription = sanitizePlainText(getCell(row, pDescCol), 500);

    let categoryId = '';
    if (categoryName) {
      categoryId = `cat_${slugifyVietnamese(categoryName)}`;
      productCategoryLabels.set(productId, { id: categoryId, name: categoryName });
    }

    const collectionIds: string[] = [];
    const collectionEntries: Array<{ id: string; name: string }> = [];
    if (rawCollections) {
      const parts = rawCollections
        .split(/[,;|]/)
        .map((s) => sanitizePlainText(s, 100))
        .filter(Boolean);
      for (const colName of parts) {
        const colId = `col_${slugifyVietnamese(colName)}`;
        if (!collectionIds.includes(colId)) {
          collectionIds.push(colId);
          collectionEntries.push({ id: colId, name: colName });
        }
      }
    }
    if (collectionEntries.length > 0) {
      productCollectionLabels.set(productId, collectionEntries);
    }

    publishedProductsById.set(productId, {
      product_id: productId,
      slug: `${slugifyVietnamese(name)}-${slugifyVietnamese(productId)}`,
      name,
      brand,
      category_id: categoryId,
      collection_ids: collectionIds,
      short_description: shortDescription,
      description: shortDescription,
      origin: '',
      shelf_life: '',
      storage_note: '',
      is_featured: false,
      is_active: true,
      sort_order: i,
      created_at: '',
    });
  }

  // Step 2: Parse published VARIANTS rows (Đăng bán === TRUE AND positive actual VND)
  const variants: VariantRow[] = [];
  const variantCountByProduct = new Map<string, number>();
  const variantByProductAndSku = new Map<string, VariantRow>();
  const seenSkuIds = new Set<string>();

  for (let i = 1; i < variantRowsRaw.length; i += 1) {
    const row = variantRowsRaw[i];
    if (!Array.isArray(row)) continue;

    if (!isPublishedTrue(getCell(row, vPubCol))) continue;

    const productId = sanitizePlainText(getCell(row, vProdIdCol), 80);
    if (!productId || !publishedProductsById.has(productId)) continue;

    const skuId = sanitizePlainText(getCell(row, vSkuCol), 80);
    const variantName = sanitizePlainText(getCell(row, vNameCol), 160);
    const priceVnd = parsePositiveVnd(getCell(row, vPriceCol));

    if (!skuId || !variantName || priceVnd === null) continue;
    if (seenSkuIds.has(skuId)) continue;
    seenSkuIds.add(skuId);

    const productVariantIndex = variantCountByProduct.get(productId) ?? 0;
    variantCountByProduct.set(productId, productVariantIndex + 1);

    const variantRow: VariantRow = {
      variant_id: skuId,
      product_id: productId,
      variant_name: variantName,
      price_vnd: priceVnd,
      sku: skuId,
      in_stock: true,
      is_default: productVariantIndex === 0,
      sort_order: productVariantIndex + 1,
    };

    variants.push(variantRow);
    variantByProductAndSku.set(`${productId}\0${skuId}`, variantRow);
  }

  // Keep only published products that have at least one valid published positive-VND variant
  const eligibleProductIds = new Set<string>();
  const products: ProductRow[] = [];
  const categoryMap = new Map<string, CategoryRow>();
  const collectionMap = new Map<string, CollectionRow>();

  for (const product of publishedProductsById.values()) {
    if (!variantCountByProduct.get(product.product_id)) continue;
    eligibleProductIds.add(product.product_id);
    products.push(product);

    const catEntry = productCategoryLabels.get(product.product_id);
    if (catEntry && !categoryMap.has(catEntry.id)) {
      categoryMap.set(catEntry.id, {
        category_id: catEntry.id,
        slug: slugifyVietnamese(catEntry.name),
        name: catEntry.name,
        description: '',
        sort_order: categoryMap.size + 1,
        is_active: true,
      });
    }

    const colEntries = productCollectionLabels.get(product.product_id) || [];
    for (const col of colEntries) {
      if (!collectionMap.has(col.id)) {
        collectionMap.set(col.id, {
          collection_id: col.id,
          slug: slugifyVietnamese(col.name),
          name: col.name,
          season_label: 'Emlee Order',
          banner_title: col.name,
          banner_subtitle: 'Tuyển chọn bánh kẹo và đồ ăn vặt tại Emlee Order.',
          sort_order: collectionMap.size + 1,
          is_active: true,
        });
      }
    }
  }

  // Step 3: Parse IMAGES!A1:J rows where Dùng trên web === TRUE for eligible products
  const images: ImageRow[] = [];
  const driveMediaByProduct: ServerDriveMediaMap = new Map();

  if (Array.isArray(imageRowsRaw) && imageRowsRaw.length > 0) {
    const iIdx = buildHeaderIndexMap(imageRowsRaw[0] || []);

    const iProdCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.productId));
    const iSkuCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.skuId));
    const iUseWebCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.useOnWeb));
    const iOrderCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.sortOrder));
    const iFileIdCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.driveFileId));
    const iDriveUrlCol = iIdx.get(normalizeHeaderKey(IMAGE_HEADERS.driveUrl));

    if (
      iProdCol === undefined ||
      iSkuCol === undefined ||
      iUseWebCol === undefined ||
      iOrderCol === undefined ||
      iFileIdCol === undefined ||
      iDriveUrlCol === undefined
    ) {
      throw new Error('INVALID_IMAGES_SCHEMA');
    }

    interface CandidateImageRow {
      productId: string;
      skuId: string;
      orderValue: number;
      sheetRowIndex: number;
      driveFileId: string;
    }

    const candidatesByProduct = new Map<string, CandidateImageRow[]>();

    for (let i = 1; i < imageRowsRaw.length; i += 1) {
      const row = imageRowsRaw[i];
      if (!Array.isArray(row)) continue;

      if (!isPublishedTrue(getCell(row, iUseWebCol))) continue;

      const productId = sanitizePlainText(getCell(row, iProdCol), 80);
      if (!productId || !eligibleProductIds.has(productId)) continue;

      const driveFileId = resolveDriveFileId(
        getCell(row, iFileIdCol),
        getCell(row, iDriveUrlCol)
      );
      if (!driveFileId) continue;

      const skuId = sanitizePlainText(getCell(row, iSkuCol), 80);
      const orderValue = parseImageSortOrder(getCell(row, iOrderCol));

      const list = candidatesByProduct.get(productId) || [];
      list.push({
        productId,
        skuId,
        orderValue,
        sheetRowIndex: i,
        driveFileId,
      });
      candidatesByProduct.set(productId, list);
    }

    for (const [productId, candidates] of candidatesByProduct.entries()) {
      candidates.sort((a, b) => {
        if (a.orderValue !== b.orderValue) {
          return a.orderValue - b.orderValue;
        }
        return a.sheetRowIndex - b.sheetRowIndex;
      });

      const product = publishedProductsById.get(productId);
      const productSlug = slugifyVietnamese(productId);
      const productMediaIndexMap = new Map<number, string>();
      const imageIdByDriveFileId = new Map<string, string>();
      let mediaIdx = 0;

      for (const candidate of candidates) {
        let imageId = imageIdByDriveFileId.get(candidate.driveFileId);
        if (!imageId) {
          const currentIdx = mediaIdx;
          mediaIdx += 1;
          imageId = `img_${productSlug}_${currentIdx}`;
          imageIdByDriveFileId.set(candidate.driveFileId, imageId);
          productMediaIndexMap.set(currentIdx, candidate.driveFileId);

          images.push({
            image_id: imageId,
            product_id: productId,
            url: `/api/catalog/media/${encodeURIComponent(productId)}/${currentIdx}`,
            alt_text: product?.name || productId,
            is_primary: currentIdx === 0,
            sort_order: currentIdx + 1,
          });
        }

        if (candidate.skuId) {
          const matchedVariant = variantByProductAndSku.get(
            `${productId}\0${candidate.skuId}`
          );
          if (matchedVariant && !matchedVariant.image_id) {
            matchedVariant.image_id = imageId;
          }
        }
      }

      if (productMediaIndexMap.size > 0) {
        driveMediaByProduct.set(productId, productMediaIndexMap);
      }
    }
  }

  const tables: RawSheetTables = {
    PRODUCTS: products,
    VARIANTS: variants,
    IMAGES: images,
    CATEGORIES: Array.from(categoryMap.values()),
    COLLECTIONS: Array.from(collectionMap.values()),
    SETTINGS: DEMO_SETTINGS,
  };

  return {
    tables,
    driveMediaByProduct,
    publishedProductsCount: products.length,
    publishedVariantsCount: variants.length,
    publishedImagesCount: images.length,
  };
}

/**
 * Validates operator access by reading the fixed Product Master spreadsheet with a newly issued
 * OAuth access token before switching the preview source to live.
 * Does not expose raw rows or Drive IDs; returns sanitized mapped tables and server-only media map.
 */
export async function validateAndFetchProductMaster(
  accessToken: string
): Promise<LiveCatalogValidationResult> {
  const result = await fetchProductMasterBatch(accessToken);

  if (result.status === 401) {
    throw new CatalogLiveUnavailableError(
      'Phiên xác thực Google không hợp lệ hoặc đã hết hạn.',
      { code: 'SHEETS_UNAUTHORIZED', reauthorizationRequired: true }
    );
  }
  if (result.status === 403) {
    throw new CatalogLiveUnavailableError(
      'Tài khoản Google này không có quyền đọc bảng Product Master được chỉ định.',
      { code: 'OPERATOR_NOT_ALLOWLISTED', reauthorizationRequired: true }
    );
  }
  if (!result.ok || !result.data || !Array.isArray(result.data.valueRanges)) {
    throw new CatalogLiveUnavailableError(
      'Không thể đọc dữ liệu danh mục từ Google Sheets lúc này.',
      { code: `SHEETS_HTTP_${result.status}`, reauthorizationRequired: false }
    );
  }

  const productsRange = result.data.valueRanges[0]?.values || [];
  const variantsRange = result.data.valueRanges[1]?.values || [];
  const imagesRange = result.data.valueRanges[2]?.values || [];

  try {
    return mapProductMasterRangesToTables(productsRange, variantsRange, imagesRange);
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'INVALID_SCHEMA';
    throw new CatalogLiveUnavailableError(
      'Cấu trúc tiêu đề cột trên Product Master không khớp định dạng PRODUCTS / VARIANTS / IMAGES.',
      { code: reason, reauthorizationRequired: false }
    );
  }
}

async function loadLiveTablesWithServerRefresh(): Promise<LiveCatalogValidationResult> {
  const accessToken = await getValidLiveAccessToken(false);

  try {
    return await validateAndFetchProductMaster(accessToken);
  } catch (err) {
    // If access token was revoked/expired early (401), attempt one server-side refresh
    if (err instanceof CatalogLiveUnavailableError && err.code === 'SHEETS_UNAUTHORIZED') {
      const refreshedToken = await getValidLiveAccessToken(true);
      try {
        return await validateAndFetchProductMaster(refreshedToken);
      } catch (retryErr) {
        markLiveSessionUnavailable('SHEETS_RETRY_FAILED', true);
        throw retryErr;
      }
    }

    if (err instanceof CatalogLiveUnavailableError && err.code === 'OPERATOR_NOT_ALLOWLISTED') {
      markLiveSessionUnavailable('OPERATOR_PERMISSION_REVOKED', true);
    }
    throw err;
  }
}

/**
 * Fetches raw tables from the active preview source.
 * Defaults explicitly to Demo Data unless live preview OAuth has been validated
 * (or CATALOG_DATA_SOURCE=google_sheets is explicitly configured).
 * In live mode, failures throw CatalogLiveUnavailableError rather than claiming sync.
 */
export async function loadRawCatalogTables(): Promise<{
  tables: RawSheetTables;
  driveMediaByProduct: ServerDriveMediaMap;
  source: 'demo' | 'google_sheets';
  isDemoData: boolean;
  spreadsheetId: string;
}> {
  const activeSource = getActivePreviewSource();

  if (activeSource === 'google_sheets') {
    const liveResult = await loadLiveTablesWithServerRefresh();
    return {
      tables: liveResult.tables,
      driveMediaByProduct: liveResult.driveMediaByProduct,
      source: 'google_sheets',
      isDemoData: false,
      spreadsheetId: FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
    };
  }

  return {
    tables: {
      PRODUCTS: DEMO_PRODUCTS,
      VARIANTS: DEMO_VARIANTS,
      IMAGES: DEMO_IMAGES,
      CATEGORIES: DEMO_CATEGORIES,
      COLLECTIONS: DEMO_COLLECTIONS,
      SETTINGS: DEMO_SETTINGS,
    },
    driveMediaByProduct: new Map(),
    source: 'demo',
    isDemoData: true,
    spreadsheetId: FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
  };
}
