import { readPicksOrder, savePicksOrder } from './server/picksOrder';
import { manageOnlineOrders, manageProcurement, submitOnlineOrder } from './server/onlineOrders';
import { Buffer } from 'node:buffer';
import { categorizeStoreCatalog } from './src/data/storeCategories';
import { DEMO_COLLECTIONS, getDemoCatalogPayload } from './src/data/demoCatalog';
import type { CatalogPayload } from './src/types/catalog';
import { readFileSync } from 'node:fs';
import { catalogFile } from './server/catalogFiles';
import { driveFolderId, inspectPublicDriveFolder, readPublicDriveProductHtml } from './server/driveFolderImport';
import { applyManualUpdates, listEditableProducts, saveManualUpdate, validateManualUpdate } from './server/manualCatalog';
import { translateCatalogFields } from './server/productTranslation';
import { getSellingPriceSettings, saveSellingPriceSettings } from './server/sellingPriceSettings';
import { attachStandaloneCatalog, listStandaloneProducts, readStandaloneImage, saveProductFeatured, saveStandaloneProduct } from './server/standaloneCatalog';
import { getStoreCategories, saveStoreCategory } from './server/storeCategoryService';
import { persistWorkerCatalogState, readWorkerCatalogState, workerCatalogImage } from './server/supabaseCatalogStorage';

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

function authConfig() {
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_WEB_API_KEY: apiKey, FIREBASE_AUTH_DOMAIN: authDomain,
    FIREBASE_WEB_APP_ID: appId } = process.env;
  return projectId && apiKey && authDomain && appId ? { projectId, apiKey, authDomain, appId } : null;
}

async function authenticate(request: Request) {
  const config = authConfig();
  const allowed = (process.env.ADMIN_GOOGLE_EMAILS ?? '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!config || !allowed.length) return json({ error: 'Đăng nhập quản trị chưa được cấu hình.' }, 503);
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token || token.length > 8192) return json({ error: 'Vui lòng đăng nhập Google.' }, 401);
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: token }),
    redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' }, 401);
  const { users } = await response.json() as { users?: { localId: string; email?: string; emailVerified?: boolean; disabled?: boolean }[] };
  const user = users?.[0];
  // Firebase has verified the exact token sent to accounts:lookup before these claims are read.
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as {
    aud?: string; iss?: string; sub?: string; firebase?: { sign_in_provider?: string };
  };
  if (!user?.email || !user.emailVerified || user.disabled || user.localId !== claims.sub ||
      claims.firebase?.sign_in_provider !== 'google.com' || claims.aud !== config.projectId ||
      claims.iss !== `https://securetoken.google.com/${config.projectId}` || !allowed.includes(user.email.toLowerCase())) {
    return json({ error: 'Tài khoản Google này chưa có quyền quản trị.' }, 403);
  }
  return { email: user.email };
}

function baseCatalog() {
  let catalog: CatalogPayload;
  try {
    catalog = JSON.parse(readFileSync(catalogFile('.catalog-published/catalog.json'), 'utf8')) as CatalogPayload;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    catalog = getDemoCatalogPayload();
  }
  return categorizeStoreCatalog(catalog, getStoreCategories());
}

function storefrontCatalog() {
  const catalog = baseCatalog();
  const collections = [...catalog.collections, ...DEMO_COLLECTIONS.filter((item) =>
    !catalog.collections.some((existing) => existing.collection_id === item.collection_id))];
  const result = attachStandaloneCatalog(applyManualUpdates({ ...catalog, collections }));
  const visibleCollections = new Set([...catalog.collections.map((c) => c.collection_id),
    ...result.products.flatMap((product) => product.collection_ids)]);
  result.collections = collections.filter((c) => visibleCollections.has(c.collection_id));
  result.products.sort((a, b) => a.sort_order - b.sort_order);
  return { ...result, picksOrder: readPicksOrder() };
}

async function adminCatalog(request: Request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin || new URL(request.url).search) {
    return json({ error: 'Hãy mở trang quản lý trực tiếp trên website.' }, 403);
  }
  const member = await authenticate(request);
  if (member instanceof Response) return member;
  const maxBytes = 15 * 1024 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Yêu cầu thiếu dữ liệu.' }, 400);
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return json({ error: 'Dữ liệu vượt quá 15 MB.' }, 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text + decoder.decode());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    body = parsed;
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, 400);
  }
  const { action, update, productId, source, categoryId } = body;
  if (action === 'list_drive_images' || action === 'read_drive_product_html') {
    const folder = driveFolderId(body.folderUrl);
    if (!folder) return json({ error: 'Dán đường dẫn thư mục Google Drive hợp lệ.' }, 400);
    try {
      if (action === 'list_drive_images') return json(await inspectPublicDriveFolder(folder));
      if (typeof body.fileId !== 'string' || !/^[\w-]{10,120}$/.test(body.fileId)) return json({ error: 'File HTML không hợp lệ.' }, 400);
      return json({ html: await readPublicDriveProductHtml(folder, body.fileId) });
    } catch {
      return json({ error: 'Không đọc được dữ liệu trong thư mục Drive công khai.' }, 422);
    }
  }
  if (action === 'translate_product_details') {
    // Only product text is forwarded to Gemini; the admin identity is used for rate limiting only.
    return json(await translateCatalogFields(body.fields, body.variantNames,
      { actor: member.email, only: body.only, force: body.force === true })
      .catch(() => ({ translations: null, uncertain: [], cached: [], error: { code: 'unavailable', message: 'Không dịch được lúc này. Dữ liệu gốc được giữ nguyên.' } })));
  }

  const state = await readWorkerCatalogState();
  const catalog = baseCatalog();
  const collections = [...catalog.collections, ...DEMO_COLLECTIONS.filter((item) =>
    !catalog.collections.some((existing) => existing.collection_id === item.collection_id))];
  if (action === 'save_price_settings') {
    const pricing = saveSellingPriceSettings(update);
    if (!pricing) return json({ error: 'Cấu hình giá không hợp lệ.' }, 400);
    await persistWorkerCatalogState(state);
    return json({ pricing });
  }
  if (action === 'save_category') {
    if (!saveStoreCategory(categoryId, update)) return json({ error: 'Danh mục không hợp lệ hoặc bị trùng.' }, 400);
    await persistWorkerCatalogState(state);
    return json({ categories: getStoreCategories() });
  }
  if (action === 'set_featured') {
    if (typeof productId !== 'string' || typeof body.featured !== 'boolean') {
      return json({ error: 'Thông tin Emlee’s Picks không hợp lệ.' }, 400);
    }
    if (!saveProductFeatured(catalog, productId, body.featured)) return json({ error: 'Không tìm thấy sản phẩm.' }, 404);
    await persistWorkerCatalogState(state);
    return json({ featured: body.featured });
  }
  if (action === 'create' || action === 'save_manual') {
    if (action === 'save_manual' && typeof productId !== 'string') return json({ error: 'Thiếu ID sản phẩm.' }, 400);
    const savedId = saveStandaloneProduct(action === 'create' ? undefined : productId as string, update, collections);
    if (!savedId) return json({ error: 'Kiểm tra lại thông tin, giá và ảnh sản phẩm.' }, 400);
    await persistWorkerCatalogState(state);
    return json({ savedId, products: listStandaloneProducts(collections) });
  }
  if (action === 'save') {
    if (source !== catalog.meta.source) return json({ error: 'Nguồn danh mục đã đổi.' }, 409);
    const entry = listEditableProducts(catalog).find(({ product }) => product.product_id === productId);
    if (!entry) return json({ error: 'Sản phẩm không còn trong danh mục nguồn.' }, 404);
    const validated = validateManualUpdate(entry.product, update, collections, entry.update);
    if (!validated) return json({ error: 'Thông tin sản phẩm hoặc giá bán không hợp lệ.' }, 400);
    saveManualUpdate(catalog, entry.product.product_id, validated);
    await persistWorkerCatalogState(state);
  } else if (action !== 'list' && action !== 'save_picks_order') {
    return json({ error: 'Thao tác không hợp lệ.' }, 400);
  }
  const manual = listStandaloneProducts(collections);
  const showSource = catalog.meta.source === 'google_sheets' || !manual.length;
  const products = [...manual, ...(showSource ? listEditableProducts(catalog) : [])];
  if (action === 'save_picks_order') {
    const picksOrder = savePicksOrder(body.order, products);
    if (!picksOrder) return json({ error: 'Danh sách Picks đã thay đổi. Hãy tải lại danh mục.' }, 409);
    await persistWorkerCatalogState(state);
    return json({ picksOrder });
  }
  return json({ source: showSource ? catalog.meta.source : 'manual', categories: getStoreCategories(),
    pricing: getSellingPriceSettings(), collections, picksOrder: readPicksOrder(), products });
}

export default {
  async fetch(request: Request) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/orders' && request.method === 'POST') {
        if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Hãy gửi đơn trực tiếp từ website.' }, 403);
        return await submitOnlineOrder(request, async () => {
          await readWorkerCatalogState();
          return storefrontCatalog();
        });
      }
      if (pathname === '/api/admin/orders' && (request.method === 'GET' || request.method === 'PATCH')) {
        if (request.method === 'PATCH' && request.headers.get('Origin') !== new URL(request.url).origin) {
          return json({ error: 'Hãy mở trang quản trị trực tiếp từ website.' }, 403);
        }
        const admin = await authenticate(request);
        return admin instanceof Response ? admin : await manageOnlineOrders(request);
      }
      if (pathname === '/api/admin/procurement' && (request.method === 'GET' || request.method === 'POST')) {
        if (request.method === 'POST' && request.headers.get('Origin') !== new URL(request.url).origin) {
          return json({ error: 'Hãy mở trang quản trị trực tiếp từ website.' }, 403);
        }
        const admin = await authenticate(request);
        return admin instanceof Response ? admin : await manageProcurement(request);
      }
      if (request.method === 'POST' && pathname === '/api/admin/catalog') return await adminCatalog(request);
      if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Phương thức không được hỗ trợ.' }, 405);
      if (pathname === '/api/health') return json({ status: 'ok' });
      if (pathname === '/api/admin/auth-config') {
        const config = authConfig();
        return config ? json(config) : json({ error: 'Đăng nhập quản trị chưa được cấu hình.' }, 503);
      }
      if (pathname === '/api/admin/session') {
        const member = await authenticate(request);
        return member instanceof Response ? member : json(member);
      }
      const media = /^\/api\/catalog\/(editor|published)-image\/([^/]+)$/.exec(pathname);
      if (media) {
        const response = await workerCatalogImage(media[1] as 'editor' | 'published', media[2]);
        if (!response.ok) return new Response(null, { status: response.status === 404 || response.status === 400 ? 404 : 502 });
        return new Response(request.method === 'HEAD' ? null : response.body, { headers: {
          'Content-Type': response.headers.get('Content-Type') ?? 'application/octet-stream',
          'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
        } });
      }
      if (pathname === '/api/catalog' || pathname.startsWith('/api/catalog/manual-image/')) {
        await readWorkerCatalogState();
        if (pathname !== '/api/catalog') {
          const img = readStandaloneImage(pathname.split('/').at(-1) ?? '');
          return img ? new Response(request.method === 'HEAD' ? null : new Uint8Array(Buffer.from(img.base64, 'base64')), {
            headers: { 'Content-Type': img.mime, 'X-Content-Type-Options': 'nosniff' },
          }) : new Response(null, { status: 404 });
        }
        return json(storefrontCatalog());
      }
      return json({ error: 'Không tìm thấy API.' }, 404);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Request failed');
      return json({ error: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' }, 503);
    }
  },
};
