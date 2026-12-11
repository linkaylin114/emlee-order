# DEPLOYMENT — Chạy local, build và triển khai Emlee Order

> Căn cứ: `package.json`, `wrangler.jsonc`, `.env.example`, `vite.config.ts` (nhánh `emlee-local-deploy`).
> **Quy trình deploy thật sự đang dùng (Git integration hay `wrangler deploy` tay) chưa xác minh được** — repo không có workflow CI, không có tài liệu deploy. Mục 5 mô tả phương án dựa trên cấu hình hiện có; xác nhận với chủ dự án trước khi dùng.
> **Không ghi giá trị Secrets vào tài liệu/commit.**

## 1. Yêu cầu

- Node.js (đã thử trên v24.19.0). Wrangler (Cloudflare CLI): cài khi cần deploy — repo **không** khai báo `wrangler` trong dependencies.
- Lockfile: repo **không có** `package-lock.json`/`bun.lock` (`bun.lock` cũ chỉ còn trong lịch sử, commit `2876670`).

## 2. Cài đặt dependencies

```bash
npm install --legacy-peer-deps
```

> ⚠️ `npm install` thường **thất bại với `ERESOLVE`** (kiểm tra ngày 2026-12-09): devDependency `esbuild@^0.25.0` xung đột với peer tùy chọn `esbuild@^0.27 || ^0.28` của `vite@8`. Cờ `--legacy-peer-deps` cài được và `lint`/`build` chạy thành công. Cách xử lý dứt điểm là task [TODO.md](TODO.md) P1-1. Thêm `--no-package-lock` nếu không muốn sinh lockfile ngoài ý muốn.

## 3. Chạy local

```bash
cp .env.example .env      # rồi điền giá trị trong .env (không commit)
npm run dev               # tsx server.ts → Express + Vite middleware, cổng 3000 (PORT)
```

Mở http://localhost:3000 (storefront) và http://localhost:3000/admin.

Lưu ý:
- `npm run dev` chạy **Express (`server.ts`)**, không phải Worker. Khi khởi động, `server.ts` gọi `initializeSupabaseCatalog()`; nếu `SUPABASE_URL`/`SUPABASE_SECRET_KEY` được đặt mà Supabase chưa có catalog → lỗi "Import the local catalog into Supabase before starting the server." Nếu **không** đặt hai biến này, catalog dùng file cục bộ/demo.
- Muốn thử đúng môi trường Worker: dùng `npx wrangler dev` (cần đăng nhập Cloudflare, và biến/secret ở `.dev.vars`). **[CẦN XÁC MINH]** chưa có ghi nhận ai đã chạy.
- Đăng nhập admin cần đủ `FIREBASE_*` + `ADMIN_GOOGLE_EMAILS`.

## 4. Build production

```bash
npm run lint      # tsc --noEmit  (đã chạy thành công, không lỗi, 2026-12-09)
npm run build     # vite build → dist/  (thành công 2026-12-09: ~434 kB JS chính, 61 kB CSS)
```

`dist/` được Worker phục vụ như static assets. Plugin trong `vite.config.ts` sao chép `src/assets` → `dist/src/assets` — giữ nguyên.

## 5. Cấu hình Cloudflare Workers

`wrangler.jsonc`:

| Khóa | Giá trị | Ý nghĩa |
| --- | --- | --- |
| `name` | `emlee-order` | Tên Worker |
| `main` | `worker.ts` | Entry |
| `compatibility_date` | `2026-12-09` | |
| `compatibility_flags` | `nodejs_compat`, `fetch_redirect_error` | `fetch_redirect_error` cho phép `redirect: 'error'` trong `fetch` |
| `workers_dev` | `true` | URL `*.workers.dev` |
| `preview_urls` | `false` | |
| `assets.directory` | `./dist` | Static assets |
| `assets.not_found_handling` | `single-page-application` | Fallback SPA |
| `assets.run_worker_first` | `["/api/*"]` | Chỉ `/api/*` vào Worker |
| `vars.EMLEE_WORKER` | `"1"` | Bắt buộc: chuyển nơi lưu file trạng thái sang `/tmp` |
| `vars.CATALOG_DATA_SOURCE` | `"demo"` | Không quyết định nguồn catalog trong Worker (xem ARCHITECTURE §5.1) |

Không có `account_id`, `routes`/tên miền riêng, KV/D1/R2 binding. Secrets/biến được Worker đọc qua `process.env` (nhờ `nodejs_compat`; **[CẦN XÁC MINH]** hành vi này với compat date hiện tại bằng cách kiểm tra thực tế khi thêm secret mới).

## 6. Environment variables và Secrets

Chỉ ghi **tên và mục đích** (đặt bằng `wrangler secret put <TÊN>` hoặc Cloudflare Dashboard → Worker → Settings → Variables and Secrets):

| Tên | Loại | Bắt buộc ở production | Mục đích |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Secret/biến | Có | URL dự án Supabase (`https://<ref>.supabase.co`) |
| `SUPABASE_SECRET_KEY` | **Secret** | Có | Khóa service/secret Supabase, **chỉ server** |
| `FIREBASE_PROJECT_ID` | Biến | Có (admin) | Project Firebase để xác minh token |
| `FIREBASE_WEB_API_KEY` | Biến | Có (admin) | Web API key Firebase (công khai ở client; dùng gọi `accounts:lookup`) |
| `FIREBASE_AUTH_DOMAIN` | Biến | Có (admin) | Auth domain cho đăng nhập Google |
| `FIREBASE_WEB_APP_ID` | Biến | Có (admin) | App ID Firebase web |
| `ADMIN_GOOGLE_EMAILS` | Biến/Secret | Có (admin) | Danh sách email Google được vào Admin, phân tách bằng dấu phẩy |
| `EMLEE_TRANS` | **Secret** | Chỉ khi dùng dịch tự động | **Khóa Gemini (Free tier) — tên secret production.** Code đọc tên này trước tiên |
| `GEMINI_API_KEY` | Secret/`.env` | Không | Phương án dự phòng (hữu ích cho `.env` local). Placeholder `MY_GEMINI_API_KEY` bị coi là chưa cấu hình |
| `GEMINI_PRODUCT_TRANSLATION_MODEL` | Biến | Không | Ghi đè model dịch (mặc định `gemini-3.5-flash-lite`, dự phòng `gemini-2.5-flash-lite`); chỉ nhận chữ/số/`.`/`-` |
| `EMLEE_WORKER` | Biến (`wrangler.jsonc`) | Có | Đặt `1` trong Worker |
| `CATALOG_DATA_SOURCE` | Biến (`wrangler.jsonc`) | — | `demo` hoặc `google_sheets` |
| `APP_URL` | Biến | Không | Có trong `.env.example`; **[CẦN XÁC MINH]** có được code dùng không |
| `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`, `GOOGLE_DRIVE_OAUTH_REDIRECT_URI`, `CATALOG_OAUTH_SETUP_TOKEN` | Secret/biến | Chỉ `server.ts` (Express) | Luồng Google Sheets/Drive OAuth; Worker không dùng |
| `PORT`, `NODE_ENV` | Biến | Local/Node | Cổng Express; `production` để phục vụ `dist/` |

Quy tắc: không bao giờ điền giá trị thật vào `.env.example`, tài liệu, commit, issue, hay chat.

## 7. Quy trình deploy (khi người dùng đã đồng ý)

```bash
git switch main                     # hoặc nhánh đã được duyệt
npm install --legacy-peer-deps
npm run lint && npm run build
npx wrangler deploy                  # cần: wrangler login, đúng tài khoản Cloudflare
```

Tuyệt đối: **không deploy khi chưa được người dùng xác nhận**; không deploy từ nhánh chưa lint/build thành công. Nếu production thực tế deploy qua Cloudflare Git integration (tự build khi push), hãy ghi lại cấu hình build (lệnh, nhánh theo dõi) vào mục này **[CẦN XÁC MINH]**.

### 7b. Deploy tính năng dịch Gemini (hướng dẫn)

1. **Secret:** `EMLEE_TRANS` đã được lưu trên Cloudflare (người dùng xác nhận). Kiểm tra tên (không xem giá trị): `npx wrangler secret list` hoặc Dashboard → Worker `emlee-order` → Settings → Variables and Secrets. Nếu thiếu: `npx wrangler secret put EMLEE_TRANS` (dán khóa ở prompt, **không** đưa vào lệnh/commit).
2. **Free tier:** dùng khóa từ Google AI Studio của dự án **chưa gắn billing**; không bật thanh toán. Code chỉ báo lỗi quota, không tự chuyển gói.
3. **Kiểm tra trước:** `npm run lint && npm run build && npm run test:translation`.
4. **Deploy** (khi người dùng đồng ý): `npx wrangler deploy` từ nhánh đã duyệt (xem mục 7).
5. **Kiểm thử trên production** (đăng nhập `/admin` → Sản phẩm → thêm/sửa → Nhập ảnh/thông tin): chọn file HTML hoặc thư mục Drive có chữ Hán → **Lấy thông tin & dịch sang tiếng Việt**. Kỳ vọng: bản nháp tiếng Việt, không còn thông báo "Chưa cấu hình khóa Gemini"; bấm **Dịch lại** ở một trường → đổi/giữ; sửa tay một trường rồi **Dịch lại toàn bộ** → trường đó được giữ nguyên. Nếu thấy "Khóa Gemini không hợp lệ" → kiểm tra giá trị secret; "hết hạn mức" → đợi và thử lại.
6. Xem log lỗi: `npx wrangler tail` (log chỉ ghi mã lỗi như `quota`, `invalid_key`, không ghi khóa hay nội dung sản phẩm).

## 8. Kiểm tra sau khi deploy (smoke test)

```bash
curl -s https://emlee-order.linkaylin411.workers.dev/api/health          # {"status":"ok"}
curl -s https://emlee-order.linkaylin411.workers.dev/api/catalog | head -c 300
curl -s -o /dev/null -w "%{http_code}\n" https://emlee-order.linkaylin411.workers.dev/api/admin/session   # 401 khi chưa đăng nhập
```

Kiểm tra thủ công: trang chủ tải đúng sản phẩm; thêm giỏ → gửi **đơn thử** (đánh dấu rõ để xóa/bỏ qua — không có chức năng xóa đơn trong Admin); `/admin` đăng nhập được và thấy đơn; mobile 375 px. (2026-12-09: ba lệnh `curl` trên trả `ok`, catalog 21 sản phẩm, `401`.)

## 9. Troubleshooting

| Triệu chứng | Nguyên nhân khả dĩ (từ code) | Hướng xử lý |
| --- | --- | --- |
| `npm install` lỗi ERESOLVE | Xung đột `esbuild` / `vite` peer | `--legacy-peer-deps`; sửa dứt điểm: TODO P1-1 |
| Admin báo "Đăng nhập quản trị chưa được cấu hình." (503) | Thiếu `FIREBASE_*` hoặc `ADMIN_GOOGLE_EMAILS` | Đặt đủ biến |
| "Tài khoản Google này chưa có quyền quản trị." (403) | Email không có trong `ADMIN_GOOGLE_EMAILS`, hoặc không phải provider Google | Thêm email, đăng nhập lại |
| "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." (401) | Token hết hạn/sai project | Đăng nhập lại; kiểm `FIREBASE_PROJECT_ID` |
| "Hãy mở trang quản lý trực tiếp trên website." (403) | Header `Origin` không khớp, hoặc có query string ở `/api/admin/catalog` | Gọi từ chính website, không dùng curl/Postman không đặt Origin |
| "Supabase catalog is missing." / lỗi 503 chung | Supabase chưa có hàng `emlee_catalog_state` `id='catalog'`, sai URL/khóa, lỗi mạng | Kiểm secrets; **không** tự chạy seed — hỏi chủ dự án |
| "Supabase catalog changed or could not be saved. Retry the update." | Xung đột `revision` (hai lần lưu đồng thời) | Tải lại và lưu lại |
| "Đơn vừa được cập nhật. Vui lòng tải lại và thử lại." (409) | Xung đột `revision` của đơn | Tải lại danh sách đơn |
| "Giá sản phẩm đã thay đổi…" (409) khi gửi đơn | Giá giỏ hàng cũ so với giá server | Khách làm mới trang |
| Dịch tự động không ra kết quả | Admin thấy thông báo tiếng Việt: thiếu/sai khóa (`EMLEE_TRANS`), hết quota (429), quá nhanh (giới hạn nội bộ), timeout 20 s, JSON lỗi; hoặc văn bản không có chữ Hán (không cần dịch) | Làm theo thông báo; mục 7b; client vẫn có bản nháp từ điển cục bộ |
| Ảnh nhập từ Drive không hiện | Thư mục không công khai, hoặc Drive chặn thumbnail | Dùng ảnh tải từ máy (≤ 1 MB) |

## 10. Rollback

Chưa có quy trình đã kiểm chứng. Đề xuất (cần người dùng xác nhận trước khi thực hiện):

1. **Code:** Cloudflare Dashboard → Workers → `emlee-order` → Deployments → chọn bản trước → *Rollback* (hoặc `npx wrangler rollback`). Hoặc `git revert <commit>` rồi build + deploy lại.
2. **Dữ liệu catalog:** snapshot trong `emlee_catalog_state` bị ghi đè mỗi lần lưu (chỉ giữ bản mới nhất, theo `revision`) — **không có lịch sử/backup trong repo** → cần bật backup Supabase **[CẦN XÁC MINH]** (TODO P1-2).
3. **Đơn hàng:** `emlee_orders` — sao lưu trước mọi thay đổi schema.
4. Sau rollback, chạy lại smoke test mục 8.
