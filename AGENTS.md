# AGENTS.md — Hướng dẫn chung cho AI coding agent

> Dành cho Codex, Claude Code và mọi công cụ AI khác làm việc trên repo **Emlee Order**.
> Đây là **website đang chạy thực tế** (production), không phải dự án thử nghiệm.
> Tài liệu này mô tả **hiện trạng đã xác minh từ source code**. Chỗ nào chưa xác minh được sẽ ghi rõ **[CẦN XÁC MINH]**.

## 1. Đọc gì khi bắt đầu session mới

Đọc theo thứ tự:

1. `AGENTS.md` (file này).
2. [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md) — bối cảnh sản phẩm, nghiệp vụ.
3. [docs/HANDOFF.md](docs/HANDOFF.md) — trạng thái nhiệm vụ gần nhất, việc dang dở.
4. [docs/TODO.md](docs/TODO.md) — việc cần làm theo mức ưu tiên.
5. Tài liệu kỹ thuật liên quan đến nhiệm vụ:
   - [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — kiến trúc, API, database, auth.
   - [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) — khi đụng tới giao diện.
   - [docs/FEATURES.md](docs/FEATURES.md) — chức năng và trạng thái từng chức năng.
   - [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — khi build/deploy/cấu hình môi trường.
   - [docs/CHANGELOG.md](docs/CHANGELOG.md) — lịch sử thay đổi.
6. Chạy `git status`, `git branch --show-current`, `git log --oneline -10` để biết có thay đổi chưa commit hay không.

## 2. Tổng quan dự án

| Mục | Giá trị |
| --- | --- |
| Tên | Emlee Order |
| Mô tả | Tiệm order bánh kẹo, socola, đồ ăn vặt nội địa Trung theo mùa; khách chọn hàng, gửi đơn, chủ shop quản lý đơn/sản phẩm ở trang Admin |
| GitHub | https://github.com/linkaylin114/emlee-order |
| Production | https://emlee-order.linkaylin411.workers.dev/ |
| Hosting | Cloudflare Workers (static assets + Worker API) |
| Ngôn ngữ giao diện | Tiếng Việt |
| Stack | React 19 + Vite 8 + Tailwind CSS 4 (frontend); Cloudflare Worker `worker.ts` (backend production); Express `server.ts` (dev/chạy Node); Supabase (dữ liệu); Firebase Auth đăng nhập Google (Admin) |

> ⚠️ **Lưu ý về branch:** từ 2026-12-11, `main` chứa code production (Cloudflare Worker, Supabase, Firebase Auth admin), đã hợp nhất từ `emlee-local-deploy`. Tạo nhánh mới từ `main`. Bản AI Studio/Firestore cũ (commit `2876670`) chỉ còn trong lịch sử Git, file của nó **không** được đưa lại. Nếu thấy `emlee-local-deploy` có commit mới hơn `main`, báo người dùng trước khi làm.

## 3. Nguyên tắc bắt buộc

1. **Tiếp tục trên source hiện tại**, không xây lại dự án, không đổi framework/kiến trúc khi chưa được yêu cầu.
2. **Đọc tài liệu trước khi làm** (mục 1).
3. **Ưu tiên giải pháp đơn giản, dễ bảo trì**, phù hợp kiến trúc hiện tại.
4. **Không tự ý đổi UI/UX** ngoài phạm vi yêu cầu. **Không đổi nhận diện thương hiệu** (màu, font, logo, giọng văn) khi chưa được yêu cầu.
5. **Không xóa tính năng đang hoạt động.**
6. **Không tự ý đổi database schema** hoặc chạy migration có rủi ro mất dữ liệu.
7. **Không hardcode API key, token, secret.** Không đưa Secrets lên GitHub. Không in giá trị secret ra log, tài liệu hay chat.
8. **Không tự động kích hoạt dịch vụ trả phí** (Gemini trả phí, Supabase nâng gói, Cloudflare add-on…).
9. **Không merge vào `main`, không deploy production** khi chưa được người dùng xác nhận rõ ràng.
10. **Không ghi nhận tính năng là hoàn thành nếu chưa có căn cứ kiểm thử.** Dùng đúng các nhãn trạng thái trong [docs/FEATURES.md](docs/FEATURES.md).
11. **Source và tài liệu mâu thuẫn:** tìm nguyên nhân, báo cáo người dùng trước khi sửa. Source code là nguồn sự thật cho hành vi; hỏi người dùng nếu không rõ ý định.
12. **Chưa đủ dữ liệu** thì ghi **[CẦN XÁC MINH]**, không suy diễn.

## 4. Cấu trúc source code

```
worker.ts                    Entry Cloudflare Worker (production API)
server.ts                    Express server (dev local / chạy Node; nhiều endpoint hơn worker)
wrangler.jsonc               Cấu hình Cloudflare Worker + static assets
server/                      Module backend dùng chung cho cả worker.ts và server.ts
  onlineOrders.ts            Tạo/đọc/cập nhật đơn hàng (Supabase REST)
  supabaseCatalogStorage.ts  Lưu snapshot catalog + ảnh vào Supabase
  manualCatalog.ts           Ghi đè (override) thông tin sản phẩm nguồn
  standaloneCatalog.ts       Sản phẩm tạo tay trong Admin
  storeCategoryService.ts    Danh mục
  sellingPriceSettings.ts    Cấu hình công thức giá
  driveFolderImport.ts       Đọc thư mục Google Drive công khai (ảnh + HTML)
  productTranslation.ts      Dịch Trung→Việt bằng Gemini REST (secret EMLEE_TRANS; fallback GEMINI_API_KEY)
  adminAuth.ts               Xác thực admin cho Express (firebase-admin)
  googleOAuth.ts, googleDriveOAuth.ts, sheetsAdapter.ts, driveMediaService.ts, catalogService.ts
                             Luồng Google Sheets/Drive OAuth (chủ yếu cho server.ts)
src/                         Frontend React
  App.tsx                    Router tự viết (History API): `/` storefront, `/admin*` quản trị
  components/                Storefront; components/admin/ cho trang Admin
  hooks/useCart.ts, useOrders.ts
  data/demoCatalog.ts, storeCategories.ts   Dữ liệu demo/mặc định, phân loại
  types/catalog.ts, order.ts
  utils/format.ts, sellingPriceEstimate.ts
  index.css                  Tailwind v4 `@theme` + utility class riêng
supabase/migrations/         SQL migration (hiện chỉ có bảng đơn hàng)
scripts/                     Script seed/import một lần
```

Chi tiết: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 5. Coding conventions (đúc kết từ code hiện có)

- TypeScript, ES modules, JSX `react-jsx`. Không có Prettier/ESLint cho TS; kiểm tra kiểu bằng `npm run lint` (= `tsc --noEmit`).
- Component React dạng function, export có tên (`export function Foo`), `App.tsx` là `export default`.
- Style bằng **class Tailwind trực tiếp trong JSX** với màu hex tuỳ ý (`text-[#902E25]`). Token `@theme` có trong `src/index.css` nhưng phần lớn component dùng hex trực tiếp — **giữ nguyên phong cách này**, không refactor hàng loạt.
- Chuỗi hiển thị cho người dùng: **tiếng Việt**, văn phong thân thiện (xem [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) mục "Văn phong").
- Thông báo lỗi API trả về JSON `{ error: "<tiếng Việt>" }`; response nhạy cảm có `Cache-Control: no-store, private`.
- Validation phía server **bắt buộc** (giới hạn độ dài, kiểu dữ liệu, kích thước body). Không tin dữ liệu từ client, kể cả giá trong giỏ hàng.
- Mã nghiệp vụ dùng tên field `snake_case` (khớp schema Google Sheets/Supabase); biến TS dùng `camelCase`.
- Khi sửa `worker.ts`, **kiểm tra tương ứng trong `server.ts`** (và ngược lại) vì hai file lặp logic route.

## 6. Quy tắc chỉnh sửa UI/UX

- Chỉ sửa UI trong phạm vi được yêu cầu. Xem [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) trước khi thêm/sửa component.
- Giữ phong cách "scrapbook" (giấy kem, dải sọc, highlight, sticker), bo góc nhỏ (2–6 px), phông Be Vietnam Pro + Pacifico.
- Phải dùng được trên **mobile trước** (khách chủ yếu xem qua điện thoại — **[CẦN XÁC MINH bằng số liệu truy cập]**; code có nhiều xử lý mobile riêng như `MobileCartBar`).
- Tôn trọng `prefers-reduced-motion` (đã có trong `index.css`), giữ `focus-visible` và `aria-label` có sẵn.
- Không thêm thư viện UI mới nếu không cần.

## 7. Quy tắc bảo mật

- Secrets chỉ nằm ở Cloudflare Workers Secrets (production) hoặc `.env` local (đã `.gitignore` qua `.env*`). Chỉ `.env.example` được commit, **không điền giá trị thật**.
- Danh sách tên Secrets và mục đích: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). **Không ghi giá trị.**
- `SUPABASE_SECRET_KEY` chỉ dùng phía server. Bảng `emlee_orders` bật RLS và thu hồi quyền `anon/authenticated` — **không** nới quyền này.
- Admin API yêu cầu `Authorization: Bearer <Firebase ID token>`, provider `google.com`, email đã xác minh và nằm trong `ADMIN_GOOGLE_EMAILS`. Không thêm đường tắt bỏ qua kiểm tra này.
- Các route POST/PATCH admin và `/api/orders` kiểm tra `Origin` trùng origin của request. Giữ nguyên.
- `firebase-applet-config.json`/`firestore.rules` chỉ còn trong lịch sử Git (commit `2876670`, di sản AI Studio). Không khôi phục, không dùng.
- Không commit file `.catalog-*.json`, `.catalog-*/` (đã `.gitignore`), vì có thể chứa dữ liệu cửa hàng.
- Khi nghi ngờ lộ secret: dừng lại, báo người dùng để họ **rotate** key.

## 8. Quy tắc quản lý database

Dữ liệu hiện nằm ở **Supabase**:

| Đối tượng | Vai trò | Có migration trong repo? |
| --- | --- | --- |
| Bảng `public.emlee_orders` | Đơn hàng | Có: `supabase/migrations/202612090001_orders.sql` |
| Bảng `public.emlee_catalog_state` (`id='catalog'`, `revision`, `snapshot`) | Snapshot catalog/danh mục/giá/ghi đè | **Không** — được code dùng nhưng chưa có migration **[CẦN XÁC MINH cách tạo]** |
| Storage bucket `emlee-catalog-media` | Ảnh sản phẩm | **Không** |

Quy tắc:

- **Không** đổi schema, drop/alter bảng, xóa dữ liệu, hoặc chạy script seed (`scripts/seed-supabase-catalog.ts`) trên production khi chưa được xác nhận.
- Mọi thay đổi schema mới: viết migration trong `supabase/migrations/`, **additive** (thêm, không xóa), nêu rõ cách rollback, và chờ người dùng duyệt.
- Cập nhật catalog/đơn dùng **optimistic locking** theo cột `revision`. Giữ cơ chế này; không ghi đè không kiểm tra revision.
- Đơn hàng dùng `request_id` (UUID) làm khóa idempotency. Không phá tính idempotent.

## 9. Quy trình kiểm thử

Chưa có framework test. Chỉ có kiểm tra offline cho dịch Gemini (`npm run test:translation`, mock `fetch`, không cần khóa). Kiểm tra tối thiểu:

```bash
npm install
npm run lint     # tsc --noEmit
npm run build    # vite build -> dist/
npm run test:translation   # 21 kiểm tra offline cho server/productTranslation.ts
```

Kiểm thử thủ công theo nhiệm vụ (chạy `npm run dev`, mở http://localhost:3000):

- Storefront: tải catalog, lọc/tìm kiếm, thêm giỏ, gửi đơn, copy nội dung đơn.
- Admin (`/admin`): đăng nhập Google, danh sách/cập nhật đơn, sửa sản phẩm.
- Responsive: ~375 px và desktop.

Không báo "đã hoạt động" nếu chưa chạy kiểm tra tương ứng; ghi rõ cái gì **đã** và **chưa** kiểm thử trong [docs/HANDOFF.md](docs/HANDOFF.md).

## 10. Quy trình Git và deployment

- Làm việc trên branch riêng (`feature/...`, `fix/...`, `docs/...`). **Không commit thẳng vào `main`.**
- Commit nhỏ, thông điệp tiếng Anh ngắn, thể mệnh lệnh (khớp lịch sử hiện tại, ví dụ "Update the hero tagline").
- Không commit: `.env*` (trừ `.env.example`), `node_modules`, `dist`, `.wrangler`, file `.catalog-*`.
- **Deploy production chỉ khi người dùng xác nhận.** Quy trình: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- Cơ chế deploy tự động (Cloudflare Git integration hay `wrangler deploy` thủ công) **[CẦN XÁC MINH]** — repo không có CI/workflow.

## 11. Thay đổi cần người dùng xác nhận trước

Dừng lại và hỏi trước khi:

- Merge vào `main` hoặc deploy production.
- Đổi schema/migration/xóa dữ liệu Supabase; chạy script seed/import.
- Thêm/đổi/xoay Secrets; bật dịch vụ có phí.
- Đổi nhận diện thương hiệu, bố cục chính, nội dung hero/chính sách, thông tin liên hệ (Facebook, Zalo, group).
- Đổi luồng đặt hàng, công thức giá, cách tính tổng tiền, trạng thái đơn.
- Đổi cơ chế đăng nhập/phân quyền admin hoặc danh sách email admin.
- Xóa tính năng, xóa file lớn, đổi cấu trúc thư mục.
- Thêm dependency lớn hoặc nâng major version framework.

## 12. Khi hoàn thành nhiệm vụ

1. Chạy `npm run lint` và `npm run build` (và kiểm thử thủ công phù hợp).
2. Cập nhật [docs/CHANGELOG.md](docs/CHANGELOG.md).
3. Cập nhật trạng thái trong [docs/TODO.md](docs/TODO.md).
4. Cập nhật [docs/HANDOFF.md](docs/HANDOFF.md).
5. Cập nhật tài liệu kỹ thuật/design system **chỉ khi** nhiệm vụ làm thay đổi nội dung của chúng. Không cập nhật hàng loạt.
6. Báo cáo: đã làm gì, chưa làm gì, vấn đề còn tồn tại.
