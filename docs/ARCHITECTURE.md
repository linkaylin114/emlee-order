# ARCHITECTURE — Kiến trúc kỹ thuật Emlee Order

> Phạm vi: code production, khảo sát ở nhánh `emlee-local-deploy` @ `a86be42`; từ 2026-12-11 nằm ở `main` — xem mục 11.
> Mọi nội dung dưới đây được đọc từ source. Chỗ nào suy luận từ cấu hình ghi **[CẦN XÁC MINH]**.

## 1. Tech stack

| Lớp | Công nghệ | Căn cứ |
| --- | --- | --- |
| Frontend | React 19, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), `lucide-react`, `motion` | `package.json`, `vite.config.ts` |
| Routing | Tự viết bằng History API (`/` và `/admin*`), không dùng react-router | `src/App.tsx` |
| Backend production | Cloudflare Worker `worker.ts` (Fetch API, `nodejs_compat`) | `wrangler.jsonc` |
| Backend dev/Node | Express 4 `server.ts` (dev: Vite middleware; production-node: phục vụ `dist/`) | `server.ts` |
| Database/Storage | Supabase (PostgREST + Storage) gọi bằng `fetch`, **không** dùng SDK | `server/supabaseCatalogStorage.ts` |
| Auth admin | Firebase Authentication (Google sign-in) ở client; server xác minh token | `AdminAccess.tsx`, `worker.ts`, `server/adminAuth.ts` |
| AI dịch | Gemini REST (`generativelanguage.googleapis.com`, bằng `fetch`, không dùng SDK), model mặc định `gemini-3.5-flash-lite` | `server/productTranslation.ts` |
| Ngôn ngữ | TypeScript (`tsc --noEmit` làm lint), `tsx` chạy dev | `package.json` |

Dependencies không còn thấy dùng (di sản): `@google/genai` (từ khi dịch gọi REST trực tiếp; để nguyên, xem TODO P2-6); `firebase-admin` chỉ dùng ở `server/adminAuth.ts` (Express); `firebase` (client) dùng cho đăng nhập admin. Không có gói test. Phiên bản cụ thể: xem `package.json` (không có lockfile ở nhánh này).

## 2. Cấu trúc thư mục

Xem sơ đồ trong [AGENTS.md](../AGENTS.md#4-cấu-trúc-source-code). Bổ sung:

- `public/emlee-studio-favicon.svg`, `public/assets/aistudio/*` (ảnh di sản AI Studio).
- `src/assets/` (ảnh hero và sản phẩm demo); `vite.config.ts` có plugin sao chép `src/assets` vào `dist/src/assets` để URL kiểu `/src/assets/images/...` còn hoạt động khi build. **Không xóa plugin này.**
- `scripts/seed-supabase-catalog.ts` (nhập catalog local lên Supabase, chỉ chạy khi Supabase chưa có catalog), `scripts/import-firestore-catalog.mjs` (di sản Firestore).

## 3. Sơ đồ kiến trúc

```mermaid
flowchart LR
  subgraph Browser
    SF[Storefront React /]
    AD[Admin React /admin]
  end
  subgraph CF[Cloudflare Workers]
    AS[Static assets dist/ - SPA fallback]
    WK[worker.ts - /api/*]
  end
  subgraph SB[Supabase]
    T1[(emlee_orders)]
    T2[(emlee_catalog_state)]
    ST[(Storage: emlee-catalog-media)]
  end
  FA[Firebase Auth - Google sign-in]
  FIT[identitytoolkit.googleapis.com accounts:lookup]
  GM[Gemini API]
  GD[Google Drive công khai]

  SF -->|GET /api/catalog, POST /api/orders| WK
  AD -->|Bearer ID token| WK
  AD -.signInWithPopup.-> FA
  WK --> FIT
  WK -->|service key| T1
  WK -->|service key| T2
  WK -->|service key| ST
  WK -->|translate_product_details| GM
  WK -->|list_drive_images / read_drive_product_html| GD
  AS --- Browser
```

`wrangler.jsonc`: `assets.directory = ./dist`, `not_found_handling = single-page-application`, `run_worker_first = ["/api/*"]` → chỉ `/api/*` đi qua Worker, còn lại là static/SPA.

## 4. Frontend

- Entry `src/main.tsx` → `App.tsx`. `App` quyết định storefront hay Admin theo `pathname`; Admin được `lazy`-load (`AdminAccess`).
- Storefront: lấy catalog bằng `fetch('/api/catalog')`; state lọc/sắp xếp/giỏ nằm trong `App`; giỏ hàng lưu `localStorage` (`emlee_order_cart_v1`, `emlee_order_note_v1`; thông tin khách lưu thêm ở `CartDrawer.tsx`).
- Admin: `AdminAccess` (đăng nhập Google, lấy cấu hình Firebase từ `/api/admin/auth-config`) → `AdminWorkspace` (menu: Tổng quan, Đơn hàng, Sản phẩm, Danh mục, Cấu hình giá) → `AdminDashboard` / `AdminCatalog`. `useOrders` poll `/api/admin/orders` mỗi 30 giây và khi focus tab.
- Đường dẫn Admin: `/admin`, `/admin/orders`, `/admin/orders/:id`, `/admin/products`, `/admin/categories`, `/admin/pricing` (`/admin/catalog` → products).

## 5. Backend: hai điểm vào cho cùng một API

| | `worker.ts` (production) | `server.ts` (Express) |
| --- | --- | --- |
| Chạy ở | Cloudflare Workers | Local/Node (`npm run dev`, `npm start`) |
| Xác thực admin | `accounts:lookup` (Identity Toolkit) + kiểm tra claims thủ công | `firebase-admin` `verifyIdToken` |
| Đọc/ghi file trạng thái | thư mục `/tmp` của isolate (`EMLEE_WORKER=1`), đồng bộ với Supabase | thư mục gốc dự án |
| Google Sheets/Drive OAuth, `/api/catalog/media/...`, `/api/catalog/schema` | **Không có** | Có (nhiều route setup OAuth) |
| Lưu thay đổi | `readWorkerCatalogState()` rồi `persistWorkerCatalogState()` | `saveCatalogChange()` (hàng đợi ghi tuần tự) |

> **Rủi ro:** logic route bị lặp ở hai file. Sửa một nơi phải xem nơi kia (xem [TODO.md](TODO.md) P2-3).

### 5.1 Mô hình lưu trữ catalog (quan trọng)

Catalog **không** nằm trong các bảng quan hệ. Server giữ vài file JSON "trạng thái" và đồng bộ chúng như **một snapshot** vào Supabase:

| File (`stateFiles`) | Nội dung |
| --- | --- |
| `.catalog-standalone.json` | Sản phẩm tạo tay trong Admin (kèm ảnh base64 nếu có) |
| `.catalog-overrides.json` | Ghi đè thông tin sản phẩm nguồn (sheet/published) |
| `.catalog-categories.json` | Danh mục |
| `.catalog-price-settings.json` | Cấu hình công thức giá |
| `.catalog-published/catalog.json` | Catalog đã "xuất bản" (nguồn dữ liệu nền) |
| Ảnh: `.catalog-editor-images/*`, `.catalog-published/images/*` | Tên file = SHA-256 nội dung, lưu ở bucket `emlee-catalog-media` |

Luồng đọc (Worker): mỗi request tới `/api/catalog` gọi `readWorkerCatalogState()` → GET `emlee_catalog_state?id=eq.catalog` → ghi lại các file vào `/tmp` → dựng payload. Luồng ghi: sửa file trong `/tmp` → `persist()` upload ảnh mới, rồi `PATCH ... ?id=eq.catalog&revision=eq.<n>` (optimistic locking; xung đột sẽ báo lỗi "Retry the update").

Thứ tự ưu tiên khi dựng catalog hiển thị (`worker.ts` → `storefrontCatalog()`): catalog đã xuất bản (nếu có, nếu không thì `getDemoCatalogPayload()`) → phân loại theo `storeCategories` → thêm collections demo còn thiếu → áp ghi đè (`applyManualUpdates`) → gắn sản phẩm tạo tay (`attachStandaloneCatalog`) → sắp theo `sort_order`.

`wrangler.jsonc` đặt `CATALOG_DATA_SOURCE="demo"`, nhưng production hiện trả `meta.source = "google_sheets"` (từ snapshot đã xuất bản). Nghĩa là biến này **không** quyết định nguồn trong Worker. **[CẦN XÁC MINH]** snapshot được tạo lần đầu bằng cách nào (script seed chạy từ máy local với catalog lấy từ Google Sheets qua `server.ts`).

## 6. Database schema

### `public.emlee_orders` (có migration: `supabase/migrations/202612090001_orders.sql`)

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `request_id` | uuid PK | Khóa idempotency từ client |
| `order_code` | text unique | `EML-YYMMDD-<12 hex>` |
| `created_at` | timestamptz | mặc định `now()` |
| `revision` | integer | tăng khi admin cập nhật (optimistic lock) |
| `record` | jsonb | Toàn bộ `OrderRecord` (khách, địa chỉ, items[], trạng thái…) |

RLS bật; thu hồi quyền `public/anon/authenticated`; chỉ `service_role` có select/insert/update. Index `emlee_orders_created_idx(created_at desc)`.

### `public.emlee_catalog_state` và bucket `emlee-catalog-media`

Được code sử dụng (`server/supabaseCatalogStorage.ts`): cột `id` ('catalog'), `revision` (int), `snapshot` (json: `{files, media[]}`). **Không có migration trong repo.** Schema thực tế, RLS, cách tạo bucket: **[CẦN XÁC MINH]** (xem [TODO.md](TODO.md) P1-2).

### Mô hình dữ liệu TypeScript

`src/types/catalog.ts` (khớp 6 tab Google Sheets: PRODUCTS, VARIANTS, IMAGES, CATEGORIES, COLLECTIONS, SETTINGS) và `src/types/order.ts` (ORDERS, ORDER_ITEMS). Trạng thái đơn: `pending, confirmed, processing, shipping, completed, cancelled`. Thanh toán: `unpaid, deposited, paid, refunded`.

## 7. API endpoints (Worker production)

| Method + Path | Auth | Mục đích |
| --- | --- | --- |
| `GET /api/health` | Không | `{status:"ok"}` |
| `GET /api/catalog` | Không | Catalog công khai (kèm `meta.source`) |
| `GET /api/catalog/manual-image/:id` | Không | Ảnh sản phẩm tạo tay (chỉ khi không bị ẩn) |
| `GET /api/catalog/(editor\|published)-image/:sha256.ext` | Không | Ảnh từ Supabase Storage; `Cache-Control` 1 năm, immutable |
| `POST /api/orders` | Không; kiểm `Origin` | Gửi đơn. Body ≤ 32 KB, ≤ 50 dòng, SL 1–99 mỗi dòng |
| `GET /api/admin/auth-config` | Không | Trả cấu hình Firebase web (projectId, apiKey, authDomain, appId) |
| `GET /api/admin/session` | Bearer | Xác nhận phiên admin |
| `GET /api/admin/orders` | Bearer | Danh sách đơn (phân trang 500/lần) |
| `PATCH /api/admin/orders` | Bearer + Origin | Cập nhật `order_status`, `payment_status`, `shipping_fee_vnd`, `admin_note` |
| `POST /api/admin/catalog` | Bearer + Origin, body ≤ 15 MB, không query string | Thao tác catalog theo `action` (bên dưới) |

`translate_product_details` nhận `{fields, variantNames[], only?: string[], force?: boolean}` và trả `{translations, uncertain[], cached[], model?, error?:{code,message,retryAfterSeconds?}}` (luôn HTTP 200 khi đã qua xác thực; lỗi dịch nằm ở `error`; `code` ∈ `not_configured, invalid_key, quota, rate_limited, timeout, bad_response, unavailable`).

`action` của `POST /api/admin/catalog`: `list`, `save` (ghi đè sản phẩm nguồn), `create`, `save_manual` (sản phẩm tạo tay), `save_category`, `save_price_settings`, `list_drive_images`, `read_drive_product_html`, `translate_product_details`.

Express (`server.ts`) có thêm: `/api/catalog/schema`, `/api/catalog/media/:productId/:index`, các trang/callback OAuth Google Sheets & Drive (`OAUTH_SETUP_PATH`, `DRIVE_OAUTH_SETUP_PATH`…). Không có trong Worker.

Các route không khớp trả `404 {error}`; phương thức ngoài GET/HEAD/POST/PATCH trả 405.

## 8. Authentication và authorization

1. Admin bấm đăng nhập → `signInWithPopup(GoogleAuthProvider)` bằng cấu hình Firebase lấy từ `/api/admin/auth-config` (không hardcode ở client).
2. Mỗi request admin gửi `Authorization: Bearer <ID token>` (≤ 8192 ký tự).
3. Worker gọi `identitytoolkit.googleapis.com/v1/accounts:lookup`, rồi kiểm: email tồn tại và đã xác minh, tài khoản không bị khóa, `localId == sub`, `sign_in_provider == google.com`, `aud == FIREBASE_PROJECT_ID`, `iss == https://securetoken.google.com/<projectId>`, và email nằm trong `ADMIN_GOOGLE_EMAILS` (so sánh không phân biệt hoa thường).
4. Thiếu cấu hình → `503 "Đăng nhập quản trị chưa được cấu hình."`; không token → 401; sai quyền → 403.
5. Các route ghi (`POST /api/admin/catalog`, `PATCH /api/admin/orders`) và `/api/orders` yêu cầu header `Origin` trùng origin request (chống CSRF/cross-site).

Không có phân quyền theo vai trò: **mọi email trong whitelist đều có quyền admin đầy đủ**.

Ghi chú: Worker tin claims đã decode sau khi Identity Toolkit chấp nhận token (không tự verify chữ ký). Hợp lý nhưng cần giữ nguyên thứ tự kiểm tra.

## 9. Luồng dữ liệu chính

**Đặt đơn:** `CartDrawer` → `submitOrder()` (`useOrders.ts`) → `POST /api/orders` → `submitOnlineOrder`: validate → tra idempotency → tải catalog → với mỗi dòng kiểm sản phẩm `is_active`, phân loại `in_stock`, và `priceVnd == variant.price_vnd` (khác → 409) → dựng đơn (ship = 0) → `POST emlee_orders?on_conflict=request_id` (ignore-duplicates). Khách nhận `admin_note` rỗng.

**Nhập sản phẩm (Admin):** `ImageImportPanel` đọc (a) file HTML lưu từ trang sản phẩm (≤ 20 MB, trích ảnh/tên/thông số/phân loại bằng `htmlImageSources.ts`, `productSourceDetails.ts`, `productSourceVariants.ts`) hoặc (b) thư mục Google Drive **công khai** (`list_drive_images`, `read_drive_product_html`) → bản nháp tiếng Việt: dịch bằng từ điển cục bộ trước, sau đó gọi `translate_product_details` (Gemini) để cải thiện → admin xem/chỉnh → lưu.

**Ảnh:** ảnh tải từ máy: JPEG/PNG/WebP ≤ 1 MB, gửi dạng data URL, server kiểm chữ ký file (magic bytes) rồi lưu theo SHA-256. Ảnh nhập từ Drive/HTML được **giữ dạng URL https** (không sao chép về Supabase) — phụ thuộc nguồn ngoài còn truy cập được. Không có bước resize/nén ảnh ở client hay server (không thấy `canvas`/thư viện ảnh trong code).

**Giá:** `estimateSellingPrice({couponCny, weightGrams}, settings)` chạy ở client khi nhập phân loại; admin có thể sửa tay `price_vnd`. Cấu hình lưu bằng `save_price_settings`.

## 10. Tích hợp bên thứ ba

| Dịch vụ | Dùng để | Cấu hình |
| --- | --- | --- |
| Cloudflare Workers | Hosting | `wrangler.jsonc` |
| Supabase | Đơn hàng, snapshot catalog, ảnh | `SUPABASE_URL`, `SUPABASE_SECRET_KEY` |
| Firebase Auth + Identity Toolkit | Đăng nhập admin | `FIREBASE_*`, `ADMIN_GOOGLE_EMAILS` |
| Google Gemini (Free tier) | Dịch Trung→Việt; chỉ backend gọi; chỉ gửi văn bản sản phẩm | Secret `EMLEE_TRANS` (fallback `GEMINI_API_KEY`) |
| Google Drive (thư mục công khai) | Nhập ảnh/HTML | Không cần khóa; chỉ nhận URL `https://drive.google.com/drive/folders/<id>` |
| Google Sheets/Drive OAuth | Nguồn catalog "live" | Chỉ `server.ts`; `GOOGLE_OAUTH_*`, `CATALOG_OAUTH_SETUP_TOKEN` |
| Google Fonts | Be Vietnam Pro, Pacifico | `index.html` |

## 11. Di sản và khác biệt giữa các nhánh

- `main`: code production. Ngày 2026-12-11 đã hợp nhất `emlee-local-deploy` bằng merge giữ nguyên cây production (`-s ours`).
- Bản AI Studio/Firebase Firestore (`firestore.rules`, `firebase-applet-config.json`, `security_spec.md`, `src/firebase.ts`, `bun.lock`) chỉ còn trong lịch sử, commit `2876670`. **Không** có Worker/Supabase.
- `emlee-local-deploy`: nhánh production cũ, giữ lại để tham chiếu.
- `package.json` vẫn mang tên `react-example`; `metadata.json` và `public/assets/aistudio/` là di sản AI Studio.
