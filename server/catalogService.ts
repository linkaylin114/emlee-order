import { catalogFile } from './catalogFiles';
import { readFileSync } from 'node:fs';
import type { CatalogPayload, RawSheetTables } from '../src/types/catalog';
import { hydrateCatalog } from '../src/data/demoCatalog';
import { CatalogLiveUnavailableError, getActivePreviewSource } from './googleOAuth';
import {
  FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
  LIVE_CATALOG_TABS,
  type ServerDriveMediaMap,
  loadRawCatalogTables,
} from './sheetsAdapter';

interface CacheEntry {
  source: 'demo' | 'google_sheets';
  payload: CatalogPayload;
  driveMediaByProduct: ServerDriveMediaMap;
  expiresAt: number;
}

const CACHE_TTL_MS = 60_000; // 60s cache for Google Sheets rate-limit hygiene
let catalogCache: CacheEntry | null = null;

export function invalidateCatalogCache(): void {
  catalogCache = null;
}

/**
 * Primes the catalog cache immediately after a validated live OAuth Product Master read
 * so the storefront receives fresh sanitized live data without an extra upstream read.
 * The Drive file ID map stays strictly in server process memory.
 */
export function primeLiveCatalogCache(
  tables: RawSheetTables,
  driveMediaByProduct: ServerDriveMediaMap = new Map()
): CatalogPayload {
  const payload = hydrateCatalog(tables, {
    source: 'google_sheets',
    isDemoData: false,
    spreadsheetId: FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
    demoNotice: '',
  });

  catalogCache = {
    source: 'google_sheets',
    payload,
    driveMediaByProduct,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return payload;
}

function readPublishedCatalog(): CatalogPayload | undefined {
  try {
    const file = readFileSync(catalogFile('.catalog-published/catalog.json'), 'utf8');
    return JSON.parse(file) as CatalogPayload;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export async function getCatalog(forceRefresh = false): Promise<CatalogPayload> {
  const now = Date.now();
  const activeSource = getActivePreviewSource();
  if (activeSource === 'demo') {
    const published = readPublishedCatalog();
    if (published) return published;
  }

  if (
    !forceRefresh &&
    catalogCache &&
    catalogCache.source === activeSource &&
    catalogCache.expiresAt > now
  ) {
    return catalogCache.payload;
  }

  const raw = await loadRawCatalogTables().catch((error: unknown) => {
    if (error instanceof CatalogLiveUnavailableError) {
      const published = readPublishedCatalog();
      if (published) return published;
    }
    throw error;
  });
  if ('meta' in raw) return raw;
  const payload = hydrateCatalog(raw.tables, {
    source: raw.source,
    isDemoData: raw.isDemoData,
    spreadsheetId: raw.spreadsheetId,
    demoNotice: raw.isDemoData
      ? 'Đang hiển thị dữ liệu mẫu để kiểm tra giao diện. Catalog chính thức sẽ đồng bộ từ Google Sheets.'
      : '',
  });

  catalogCache = {
    source: raw.source,
    payload,
    driveMediaByProduct: raw.driveMediaByProduct,
    expiresAt: now + CACHE_TTL_MS,
  };

  return payload;
}

/**
 * Resolves a catalog-listed (productId, index) pair to its private Google Drive file ID
 * strictly inside server memory. Returns null when not in live mode or not found.
 */
export async function resolveCatalogMediaDriveFileId(
  productId: string,
  index: number
): Promise<string | null> {
  if (!productId || !Number.isInteger(index) || index < 0) {
    return null;
  }

  const activeSource = getActivePreviewSource();
  if (activeSource !== 'google_sheets') {
    return null;
  }

  const now = Date.now();
  if (!catalogCache || catalogCache.source !== 'google_sheets' || catalogCache.expiresAt <= now) {
    await getCatalog(false);
  }

  if (!catalogCache || catalogCache.source !== 'google_sheets') {
    return null;
  }

  return catalogCache.driveMediaByProduct.get(productId)?.get(index) ?? null;
}

export function getSchemaDocumentation() {
  return {
    spreadsheetId: FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
    liveReadTabs: LIVE_CATALOG_TABS,
    readOnlyScope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    excludedSheets: ['ORDERS', 'ORDER_ITEMS'],
    columns: {
      PRODUCTS: [
        'ID sản phẩm',
        'Tên tiếng Việt',
        'Thương hiệu',
        'Danh mục',
        'Bộ sưu tập',
        'Đăng bán',
        'Mô tả ngắn',
      ],
      VARIANTS: [
        'ID SKU',
        'ID sản phẩm',
        'Phân loại tiếng Việt',
        'Giá bán (VNĐ)',
        'Đăng bán',
      ],
      IMAGES: [
        'ID sản phẩm',
        'ID SKU',
        'Dùng trên web',
        'Thứ tự',
        'ID tệp Drive',
        'Ảnh trên Drive',
      ],
    },
  };
}
