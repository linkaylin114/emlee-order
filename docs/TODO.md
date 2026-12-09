# TODO — Công việc cần thực hiện

> Cập nhật: 2026-12-09. Căn cứ: khảo sát source nhánh `emlee-local-deploy` @ `a86be42` và kiểm tra build/API công khai.
> Ưu tiên: **P0** Critical · **P1** High · **P2** Improvement · **P3** Nice to have.
> Trạng thái: `Chưa bắt đầu` · `Đang làm` · `Chờ người dùng` · `Hoàn thành`. **Chỉ đánh `Hoàn thành` khi có căn cứ kiểm thử** (ghi căn cứ vào [HANDOFF.md](HANDOFF.md)).
> Các mục **P1–P3 dưới đây là đề xuất của người lập tài liệu**, chưa được chủ dự án duyệt, trừ P0-1 (do người dùng yêu cầu).

---

## P0 — Critical

### P0-1. Tích hợp Google Gemini API (Free tier) cho dịch tự động sản phẩm trong Admin
- **Trạng thái:** `Chưa bắt đầu` — **chưa được xác nhận tích hợp và kiểm thử thành công.**
- **Mục tiêu:** Chức năng "dịch tự động" khi nhập sản phẩm (Trung → Việt) dùng được Gemini Free tier ở production.
- **Bối cảnh đã xác minh:**
  - Người dùng đã lưu API key trong **Cloudflare Workers Secrets** với tên **`EMLEE_TRANS`** (người dùng cung cấp, **không thể xác minh từ repo**; không ghi giá trị).
  - Code dịch **đã tồn tại**: `server/productTranslation.ts` (thư viện `@google/genai`, model mặc định `gemini-2.5-flash-lite`, timeout 12 s, `responseMimeType: application/json`) được gọi qua `POST /api/admin/catalog` với `action: "translate_product_details"` (`worker.ts`, `server.ts`), client gọi từ `AdminCatalog.tsx` (`translateProduct`) → `ImageImportPanel.tsx`.
  - **Sai khác tên secret:** code đọc `process.env.GEMINI_API_KEY`, **không** đọc `EMLEE_TRANS`. Nếu `GEMINI_API_KEY` không có (hoặc là placeholder `MY_GEMINI_API_KEY`) hàm trả `null` và client âm thầm dùng từ điển cục bộ → người dùng sẽ không thấy lỗi.
  - Server nuốt mọi lỗi (`.catch(() => null)`), nên lỗi Gemini (sai key, hết quota, mạng) **không hiển thị** cho admin.
  - `.env.example` có `GEMINI_API_KEY` nhưng ghi là "optional"; `metadata.json` còn cờ AI Studio `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` (di sản).
- **Việc cần làm (đề xuất, chờ người dùng chọn hướng):**
  1. **Quyết định tên secret** — (a) thêm secret `GEMINI_API_KEY` trên Cloudflare (không sửa code); hoặc (b) sửa `productTranslation.ts` đọc `EMLEE_TRANS` (có thể fallback `GEMINI_API_KEY`), cập nhật `.env.example` và [DEPLOYMENT.md](DEPLOYMENT.md). Đây là thay đổi cấu hình/secret → **hỏi người dùng trước**.
  2. Kiểm chứng `@google/genai` chạy được trong runtime Workers (`nodejs_compat`); nếu không, gọi REST Gemini bằng `fetch`.
  3. Kiểm chứng `process.env.<SECRET>` có giá trị trong Worker (cấu hình hiện tại: `nodejs_compat`, compat date 2026-12-09).
  4. Trả về cho admin trạng thái rõ ràng (đã dịch bằng Gemini / dùng từ điển / lỗi quota / chưa cấu hình) thay vì im lặng.
  5. Giữ Free tier: không bật billing; xử lý giới hạn tốc độ/quota (thử lại có giới hạn hoặc báo lỗi); xác nhận điều khoản hiện hành của Google về dữ liệu gửi qua Free tier trước khi gửi nội dung sản phẩm.
  6. Không đưa key vào code/log/tài liệu.
- **Dependencies:** quyền truy cập Cloudflare Dashboard/Wrangler của người dùng để đặt/kiểm tra secret; quyết định ở bước 1; model Gemini còn khả dụng ở Free tier **[CẦN XÁC MINH]**.
- **Tiêu chí hoàn thành:**
  - Trong Admin, nhập một sản phẩm có nội dung chữ Hán → tên/mô tả/bảo quản/tên phân loại được dịch **bằng Gemini** (phân biệt được với từ điển cục bộ), thành công trên **production**, được người dùng xác nhận.
  - Khi key sai/thiếu/quota hết → admin thấy thông báo tiếng Việt rõ ràng; nhập sản phẩm vẫn dùng được (fallback).
  - `npm run lint` và `npm run build` thành công; không có secret trong Git diff.
  - [HANDOFF.md](HANDOFF.md), [FEATURES.md](FEATURES.md) (B7), [DEPLOYMENT.md](DEPLOYMENT.md) và [CHANGELOG.md](CHANGELOG.md) được cập nhật.
- **Không thuộc nhiệm vụ lập tài liệu hiện tại** (nhiệm vụ này cấm triển khai Gemini).

---

## P1 — High priority

### P1-1. `npm install` thất bại và không có lockfile
- **Trạng thái:** `Chưa bắt đầu`.
- **Vấn đề (xác minh 2026-12-09):** `npm install` báo `ERESOLVE`: `esbuild@^0.25.0` (devDependency) xung đột với peer tùy chọn `esbuild@^0.27 || ^0.28` của `vite@8`. Nhánh không có `package-lock.json`/`bun.lock` nên bản cài không tái lập được. Build chạy được với `--legacy-peer-deps`.
- **Mục tiêu:** cài đặt sạch, tái lập được.
- **Việc cần làm:** nâng/bỏ `esbuild` devDependency cho khớp peer; chọn một package manager và commit lockfile; ghi vào DEPLOYMENT.md. Cần người dùng duyệt (đổi dependency).
- **Dependencies:** biết Cloudflare build (nếu dùng Git integration) dùng package manager nào (P1-3).
- **Hoàn thành khi:** `npm ci` (hoặc tương đương) thành công trên máy sạch; `lint` + `build` pass.

### P1-2. Schema Supabase của catalog chưa nằm trong repo
- **Trạng thái:** `Chưa bắt đầu` — cần người dùng cung cấp/xuất schema thực tế.
- **Vấn đề:** code dùng bảng `emlee_catalog_state`, bucket `emlee-catalog-media`, nhưng chỉ có migration cho `emlee_orders`. Không biết RLS/policy của bảng này và bucket (private? — code gọi `storage/v1/object/authenticated/...`). Snapshot bị ghi đè mỗi lần lưu, không có lịch sử/backup trong repo.
- **Việc cần làm:** xuất schema thật từ Supabase → thêm migration **idempotent, additive**; ghi RLS/bucket policy; bật/ghi nhận cơ chế backup (PITR/dump).
- **Hoàn thành khi:** dựng được môi trường Supabase mới từ migration + hướng dẫn; có quy trình backup được ghi trong DEPLOYMENT.md. **Không chạy gì trên production khi chưa được duyệt.**

### P1-3. Xác nhận và ghi lại quy trình deploy thật sự
- **Trạng thái:** `Chờ người dùng`.
- **Vấn đề:** repo không có CI hay tài liệu; chưa rõ Cloudflare deploy bằng Git integration (nhánh nào) hay `wrangler deploy` tay; chưa rõ cách rollback đã dùng.
- **Hoàn thành khi:** DEPLOYMENT.md mục 5/7/10 hết nhãn **[CẦN XÁC MINH]**.

### P1-4. Hợp nhất chiến lược nhánh `main` ↔ `emlee-local-deploy`
- **Trạng thái:** `Chờ người dùng`.
- **Vấn đề:** `main` chứa bản Firestore/AI Studio cũ; code production ở `emlee-local-deploy` (18 commit phía trước điểm tách `df77908`). `main` còn commit `2876670` mà nhánh production không có. Rủi ro: agent mới clone `main` sẽ làm việc trên code cũ.
- **Việc cần làm (cần người dùng quyết):** xác định nhánh nào là nguồn sự thật; có thể merge/đổi nhánh mặc định sau khi được duyệt. **Không tự merge vào `main`.**
- **Hoàn thành khi:** nhánh mặc định phản ánh code production; AGENTS.md cập nhật.

---

## P2 — Improvement

### P2-1. Test tự động cho logic cốt lõi
- Chưa có test. Ưu tiên: `estimateSellingPrice`, validate đơn (`submitOnlineOrder`), validate sản phẩm (`validateManualUpdate`), parse HTML nhập sản phẩm. **Hoàn thành khi** có `npm test` chạy được và pass. Dependencies: chọn framework (ví dụ Vitest — chưa có trong repo; thêm dependency cần duyệt).

### P2-2. Thông báo lỗi dịch/nhập sản phẩm minh bạch cho admin
- Liên quan P0-1 (bước 4); riêng phần "Drive không công khai" đã có thông báo, kiểm tra thêm các lỗi còn lại.

### P2-3. Giảm lặp logic giữa `worker.ts` và `server.ts`
- Hai nơi triển khai cùng route (đăng nhập admin, `/api/admin/catalog`, `/api/catalog`). Rủi ro sai khác (ví dụ đã khác nhau: cách xác thực, xử lý lỗi). Trích handler dùng chung. **Hoàn thành khi** hành vi hai bên khớp và có test so sánh. Dependencies: P2-1.

### P2-4. Hiệu năng đọc catalog ở Worker
- Mỗi request `/api/catalog` và mỗi lần gửi đơn đều gọi Supabase đọc snapshot (`readWorkerCatalogState`) và ghi lại file `/tmp`. Cân nhắc cache ngắn hạn/ETag. Chỉ làm sau khi đo được (**[CẦN XÁC MINH]** độ trễ thực tế và quota Supabase).

### P2-5. Nén/resize ảnh khi tải lên
- Hiện không nén; giới hạn 1 MB buộc admin tự giảm dung lượng. Cân nhắc resize ở client (canvas) trước khi gửi. Không đổi định dạng lưu trữ hiện có.

### P2-6. Dọn di sản
- `package.json` tên `react-example`; `metadata.json` (AI Studio); `public/assets/aistudio/`; `.env.example` còn comment lỗi thời; `scripts/import-firestore-catalog.mjs`; màu `<body>`/`theme-color` trong `index.html` khác `index.css`. Không xóa khi chưa xác nhận không còn dùng.

### P2-7. Chống spam đặt đơn & thông báo đơn mới
- `/api/orders` công khai, chỉ kiểm Origin (header này không ngăn client không phải trình duyệt). Cân nhắc Cloudflare rate limiting/Turnstile; thông báo cho chủ shop (email/Zalo/Telegram). Có thể liên quan dịch vụ có phí → cần duyệt.

---

## P3 — Nice to have

- Xóa/lưu trữ đơn, tìm kiếm & lọc đơn phía server, xuất CSV/Excel.
- Chỉnh nội dung hero/liên hệ/chính sách trong Admin (hiện là hằng số trong `demoCatalog.ts`).
- Trang URL riêng cho sản phẩm (chia sẻ link), SEO/OG ảnh.
- Tên miền riêng cho Worker; analytics tôn trọng quyền riêng tư.
- CI (GitHub Actions) chạy `lint` + `build` trên PR.
- Phân quyền admin theo vai trò.

---

## Việc đã hoàn thành (nhiệm vụ lập tài liệu)

- [x] Tạo branch `docs/project-knowledge` (từ `origin/emlee-local-deploy`).
- [x] Tạo `AGENTS.md`, `CLAUDE.md`, `docs/*`. Chưa merge, chưa deploy.
