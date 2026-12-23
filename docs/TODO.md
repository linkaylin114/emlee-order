# TODO — Công việc cần thực hiện

> Cập nhật: 2026-12-09. Căn cứ: khảo sát source nhánh `emlee-local-deploy` @ `a86be42` và kiểm tra build/API công khai.
> Ưu tiên: **P0** Critical · **P1** High · **P2** Improvement · **P3** Nice to have.
> Trạng thái: `Chưa bắt đầu` · `Đang làm` · `Chờ người dùng` · `Hoàn thành`. **Chỉ đánh `Hoàn thành` khi có căn cứ kiểm thử** (ghi căn cứ vào [HANDOFF.md](HANDOFF.md)).
> Các mục **P1–P3 dưới đây là đề xuất của người lập tài liệu**, chưa được chủ dự án duyệt, trừ P0-1 (do người dùng yêu cầu).

---

- `Hoàn thành` — đã deploy bản đồng bộ giá giỏ hàng và kiểm tra gửi đơn mẫu.

- `Hoàn thành` — đã deploy phần đối chiếu mã đơn trong lịch sử Gom hàng. Xem phạm vi kiểm tra trong HANDOFF.

- `Hoàn thành` — đã chạy migration và deploy tính năng chọn sản phẩm khi gom. Xem kết quả kiểm tra trong HANDOFF.

- `Hoàn thành` — mục Gom hàng đã được duyệt ở bản local và deploy lên Cloudflare ngày 2026-12-10.

- `Hoàn thành` — đã chạy migration và deploy lịch sử Gom hàng trên Supabase. Xem kiểm tra production trong HANDOFF.

- `Hoàn thành` — đã deploy bản mô tả chi tiết cho 34 sản phẩm.

- `Hoàn thành` — đã deploy ô mô tả duy nhất và thử gợi ý mô tả khi nhập Drive/HTML trên production.

- `Hoàn thành` — đã deploy xử lý lỗi quá tải Gemini và thử Drive/HTML trên admin.

- `Hoàn thành` — đã deploy Emlee’s Picks.

- `Hoàn thành` — nút Picks trên danh sách sản phẩm đã deploy và kiểm tra bật/tắt trên admin.

- `Hoàn thành` — đã deploy và thử bộ lọc Emlee’s Picks trên admin production.

- `Hoàn thành` — đã deploy sắp xếp Emlee’s Picks và xác minh thứ tự trên storefront.

- `Hoàn thành` — đã deploy ảnh hero theo Emlee’s Picks và dải vàng mới.

## P0 — Critical

### P0-1. Tích hợp Google Gemini API (Free tier) cho dịch tự động sản phẩm trong Admin
- **Trạng thái:** `Chờ người dùng` — **đã triển khai code + kiểm thử offline (2026-12-09, nhánh `feature/gemini-translation`); CHƯA được kiểm chứng trên production với khóa thật và giao diện thật.** Không đánh `Hoàn thành` cho tới khi người dùng xác nhận.
- **Đã làm:** backend gọi Gemini REST với secret `EMLEE_TRANS` (fallback `GEMINI_API_KEY`); một request gom mọi trường + SKU, JSON có cấu trúc; kiểm tra số liệu/chữ Hán; cache (trình duyệt + Worker); giới hạn kích thước/tần suất; xử lý lỗi khóa/quota/timeout/JSON; UI dịch lại từng mục/toàn bộ, không ghi đè mục chỉnh tay. Chi tiết: [FEATURES.md](FEATURES.md) B7, [HANDOFF.md](HANDOFF.md).
- **Còn lại để đóng nhiệm vụ:**
  1. Merge/deploy nhánh (cần người dùng duyệt) rồi thử trên production theo [DEPLOYMENT.md](DEPLOYMENT.md) mục 7b.
  2. Model `gemini-3.5-flash-lite` (Free tier theo tài liệu Google, 2026-12-10; `gemini-2.5-flash` đã ngừng cho người dùng mới) — xác nhận chạy thật khi chạy thật; nếu không, đặt `GEMINI_PRODUCT_TRANSLATION_MODEL`.
  3. Xác nhận `process.env.EMLEE_TRANS` có giá trị trong Worker (nếu không: thông báo "Chưa cấu hình khóa Gemini" sẽ hiện).
  4. Đọc điều khoản dữ liệu hiện hành của Free tier (nội dung gửi đi chỉ là văn bản sản phẩm).
- **Tiêu chí hoàn thành:** dịch thành công bằng Gemini trên production được người dùng xác nhận; lỗi key/quota hiển thị rõ; dịch lại không ghi đè mục chỉnh tay; không có secret trong Git.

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

### P2-2. Thông báo lỗi nhập sản phẩm minh bạch cho admin
- Lỗi dịch đã có thông báo rõ (P0-1). Còn kiểm tra các lỗi đọc HTML/Drive khác.

### P2-3. Giảm lặp logic giữa `worker.ts` và `server.ts`
- Hai nơi triển khai cùng route (đăng nhập admin, `/api/admin/catalog`, `/api/catalog`). Rủi ro sai khác (ví dụ đã khác nhau: cách xác thực, xử lý lỗi). Trích handler dùng chung. **Hoàn thành khi** hành vi hai bên khớp và có test so sánh. Dependencies: P2-1.

### P2-4. Hiệu năng đọc catalog ở Worker
- Mỗi request `/api/catalog` và mỗi lần gửi đơn đều gọi Supabase đọc snapshot (`readWorkerCatalogState`) và ghi lại file `/tmp`. Cân nhắc cache ngắn hạn/ETag. Chỉ làm sau khi đo được (**[CẦN XÁC MINH]** độ trễ thực tế và quota Supabase).

### P2-5. Nén/resize ảnh khi tải lên
- Hiện không nén; giới hạn 1 MB buộc admin tự giảm dung lượng. Cân nhắc resize ở client (canvas) trước khi gửi. Không đổi định dạng lưu trữ hiện có.

### P2-6. Dọn di sản
- `package.json` tên `react-example`; `metadata.json` (AI Studio); `public/assets/aistudio/`; `@google/genai` không còn được dùng; `.env.example` còn comment lỗi thời; `scripts/import-firestore-catalog.mjs`; màu `<body>`/`theme-color` trong `index.html` khác `index.css`. Không xóa khi chưa xác nhận không còn dùng.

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
- [x] Code dịch Gemini (nhánh `feature/gemini-translation`) — chờ kiểm chứng production, xem P0-1.
- [x] Tạo `AGENTS.md`, `CLAUDE.md`, `docs/*`. Chưa merge, chưa deploy.
