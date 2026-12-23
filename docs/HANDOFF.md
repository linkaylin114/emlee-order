# HANDOFF — Chuyển giao giữa các AI coding agent

> **File này phải được cập nhật sau MỖI nhiệm vụ.** Thêm mục mới lên đầu phần "Nhật ký bàn giao", giữ mục "Trạng thái hiện tại" luôn đúng.
> Quy tắc: không ghi "hoàn thành" nếu chưa có căn cứ kiểm thử; không ghi secret.

## Trạng thái hiện tại (tóm tắt nhanh)

| Mục | Giá trị |
| --- | --- |
| Cập nhật lần cuối | 2026-12-10 |
| Branch làm việc | `feature/gemini-translation` (tạo từ `docs/project-knowledge`, nền `origin/emlee-local-deploy`) |
| Commit nền | `c443e17` (docs) trên `a86be42` |
| Nhánh chứa code production | `emlee-local-deploy` (**không phải** `main`) |
| Production | https://emlee-order.linkaylin411.workers.dev/ — `/api/health` ok, `/api/catalog` 21 sản phẩm (kiểm tra 2026-12-09) |
| Nhiệm vụ kế tiếp chính | TODO **P0-1** — code Gemini đã xong, **chờ merge/deploy + thử production với khóa thật** |
| Deploy | Admin phân trang, thùng rác và Gom hàng đã deploy ngày 2026-12-10 |

## Nhật ký bàn giao

### Đồng bộ giá giỏ hàng

Giỏ lấy giá mới theo mã sản phẩm và phân loại. Checkout báo giá mới qua 409 để khách xem lại trước khi gửi lại. Đã deploy Worker version `51ae0919-a085-4277-a276-34ee4326bda1`. Lint và build đạt. Trên trình duyệt với API và đơn mẫu local, thay đơn giá 120.000đ thành 130.000đ khi giỏ có hai món, tổng đổi từ 240.000đ thành 260.000đ, gửi lại thành công.

### Đối chiếu mã đơn trong lịch sử Gom hàng

Đợt mới lưu mã đơn và số lượng từng phân loại trong snapshot. Đợt cũ đối chiếu từ dữ liệu đơn còn tải được và kiểm tra số lượng. Đã chạy lint, build và bốn kiểm tra đối chiếu bằng dữ liệu mẫu. Đã deploy Worker version `63cca495-2c45-4ef9-81aa-82ffb1f68382`. Admin production tải lịch sử thành công, Supabase có 0 đợt đã chốt tại thời điểm kiểm tra nên chưa đối chiếu được một đợt thật.

### Chọn sản phẩm khi gom hàng

Thêm checkbox theo phân loại và lưu các dòng đơn đã gom trên Supabase. Lịch sử cũ vẫn tính theo toàn đơn. Đã kiểm tra TypeScript và build. Đã chạy migration trên Supabase và deploy Cloudflare Worker version `62d6d5d0-35fc-4f0f-8c87-07b812e1eab5`. Giao diện production cập nhật số phân loại khi bỏ chọn. Kiểm tra Supabase trong transaction bằng đơn mẫu: chốt hai món, chặn gom trùng và chốt món còn lại ở đợt thứ hai. Đã rollback dữ liệu thử.

### Ảnh hero theo Emlee’s Picks

- Hero dùng ba món đầu theo thứ tự Picks. Dải vàng có chữ lớn hơn, đứng yên và hai sticker ở hai đầu trên màn hình rộng. Đã kiểm tra lint, build và xác minh JS/CSS của Worker `c6761a57-113c-4ba0-99c7-948c072d01e9`.

### Sắp xếp Emlee’s Picks

- Thứ tự được lưu trong snapshot danh mục. Đã kiểm tra lint, build, lưu/đọc và sắp xếp trong dữ liệu thử. Đã deploy Worker `08b12ae8-8e33-494c-bbe5-38771b8b1774`. Thử nút lên trong admin, xác minh món lên đầu ngoài web rồi trả lại thứ tự ban đầu. Chưa thử riêng thao tác kéo thả.

### Bộ lọc Emlee’s Picks

- Bộ lọc áp dụng trước phân trang. Đã chạy lint, build và deploy Worker `5606a7b9-d8ae-4ecf-9a91-02d52d0dfb77`. Admin production trả 11 món đã chọn khi bật lọc và trở lại 20 món trang đầu khi tắt.

### Chọn nhanh Emlee’s Picks

- Đã deploy Worker `08d423f2-b12d-4fd5-ae9e-a4af1e2b9c5a`. Đã thử bật rồi tắt lại ô mai Baicaowei mix 5 vị trong admin production.

### Emlee’s Picks

- Tách khu vực gợi ý khỏi danh mục chung, dùng cờ `is_featured` sẵn có. Picks có một hàng vuốt ngang, danh mục chính có đếm trang. Đã chạy lint, build, deploy Worker `27610e56-e586-4425-887c-c532d79fd0a4` và xác minh bundle production cùng danh mục.

### 2026-12-11 — Gemini quá tải

- Thử model dự phòng cho lỗi 502/503/504. Đã chạy lint, build và 24 kiểm tra offline. Đã deploy Worker version `ce9e0ea4-b412-4881-bb45-ac4976ad3744` và gọi Gemini mới trên admin với mẫu Drive và HTML, cả hai có mô tả nháp. Chuyển model khi 503 được kiểm tra mô phỏng.

### Gợi ý mô tả trong Admin

- Đã chạy lint, build và 23 kiểm tra Gemini mô phỏng. Đã deploy Cloudflare Worker version `242174d7-0887-422b-82ff-85b46aaef139`. Kiểm tra admin production với Drive (xoài sấy) và HTML (sô-cô-la đen): Gemini trả mô tả tiếng Việt, có thể điền bản nháp vào form. Không tạo sản phẩm thử.

### Mô tả sản phẩm

- Đã kiểm tra lint, build và đối chiếu đủ 34 mô tả với danh mục công khai. Nội dung mới áp dụng khi mô tả gốc còn khớp, ưu tiên nội dung admin đã chỉnh sau đó. Đã deploy Cloudflare Worker version `031ba699-5b69-4704-bdbf-d12e08d1a899`, đối chiếu đủ 34 món và xác minh bundle production khớp bản build.

### Gom hàng dùng chung giữa các thiết bị

- Đã chạy migration Supabase và deploy Worker version `3650efa0-adbe-490c-bc6c-cba59cf713e8`.
- Đã kiểm tra lint, build và luồng API chốt, tải lại, chống trùng với Supabase mô phỏng. Production đọc bảng thành công, RPC từ chối đợt rỗng, admin API yêu cầu đăng nhập và Worker phục vụ đúng bản build. Chưa chốt đợt với đơn thật hoặc thử trên hai máy.

### 2026-12-10 — Deploy admin

- Đã chạy migration thùng rác trên Supabase và xác minh API nhận cột `trashed_at`. Đã lên lịch dọn đơn sau 30 ngày.
- Cloudflare Worker version `a636a0ea-df86-4f56-ace2-cf1756865abf`. Health OK, catalog 32 sản phẩm, gói admin khớp build, API đơn trả 401 khi chưa đăng nhập. Chưa thao tác với đơn thật.

### 2026-12-10 — Gom hàng

- Đã chạy `npm run lint`, `npm run build` và kiểm tra trang Gom hàng local hiển thị 2 đơn mẫu với 2 phân loại.
- Chưa thử chốt đợt, copy hoặc tải CSV trên giao diện. Lịch sử lưu theo trình duyệt. Chưa deploy.

### 2026-12-10 — Tích hợp Gemini (Free tier) cho dịch tự động sản phẩm

- **Agent:** Claude Code. **Branch:** `feature/gemini-translation` (từ `docs/project-knowledge`). **Commit:** xem `git log` (một commit cuối nhiệm vụ).
- **Nhiệm vụ:** TODO P0-1.
- **Đã hoàn thành (code):**
  - `server/productTranslation.ts` viết lại: gọi Gemini REST bằng `fetch` (khóa trong header `x-goog-api-key`), đọc secret **`EMLEE_TRANS`** (fallback `GEMINI_API_KEY`), model `gemini-2.5-flash-lite` → dự phòng `gemini-2.5-flash` khi 404, `responseSchema` JSON, một request cho mọi trường + SKU, kiểm tra chữ Hán/số liệu, cache 24 giờ, giới hạn tần suất (8/phút, 60/giờ mỗi admin; 12/phút toàn cục), backoff khi 429, timeout 20 s, mã lỗi có thông báo tiếng Việt.
  - `worker.ts`, `server.ts`: truyền email admin (chỉ để rate limit), `only`, `force`; trả `{translations, uncertain, cached, model, error}`. Xác thực admin giữ nguyên (đã có trước khi vào action).
  - UI (`ImageImportPanel.tsx`, `AdminCatalog.tsx`, `ProductEditor.tsx`, mới `translationCache.ts`): nút Dịch lại từng trường/SKU, Dịch lại toàn bộ, loading, cache `localStorage`, nhãn Đã chỉnh tay, cảnh báo Cần kiểm tra, không ghi đè mục chỉnh tay (dịch lại từng mục có `confirm`). Checkbox, form, dữ liệu gốc không đổi.
  - `scripts/check-product-translation.ts` + `npm run test:translation`; `.env.example` thêm `EMLEE_TRANS`.
  - Tài liệu cập nhật: FEATURES (B7), DEPLOYMENT (secret + mục 7b), ARCHITECTURE, AGENTS, TODO, CHANGELOG.
- **Bổ sung 2026-12-10:** khung kéo-thả tệp HTML trong `ImageImportPanel.tsx` (thay nút "Chọn tệp HTML"; chỉ `tsc` pass, **chưa thử kéo-thả trên trình duyệt**).
- **File đã sửa:** `server/productTranslation.ts`, `worker.ts`, `server.ts`, `src/components/admin/{ImageImportPanel,AdminCatalog,ProductEditor}.tsx`, `package.json` (chỉ thêm script), `.env.example`, `AGENTS.md`, `docs/*`. **Mới:** `src/components/admin/translationCache.ts`, `scripts/check-product-translation.ts`.
- **Quyết định & lý do:**
  1. Đọc `EMLEE_TRANS` trong code thay vì bắt người dùng tạo secret mới (người dùng đã lưu sẵn tên này).
  2. REST `fetch` thay SDK `@google/genai`: nhẹ, tránh rủi ro tương thích Workers; không đổi dependency.
  3. Lỗi dịch trả HTTP 200 + `error` để UI hiện thông báo mà vẫn dùng bản nháp từ điển (dữ liệu gốc không bao giờ bị đụng).
  4. Rate limit/cache trong bộ nhớ isolate (không thêm KV/D1 → không phát sinh dịch vụ mới). Hạn chế: không chia sẻ giữa isolate.
- **Kết quả build/test (2026-12-10):** `npm run lint` pass; `npm run build` pass (JS chính ≈ 440 kB); `npm run test:translation` → **21/21 pass** (mock fetch: batch 1 request, key chỉ ở header, không gửi dữ liệu khách, cache/force/only, 429+backoff, 400/403 key, timeout, JSON lỗi, 5xx, fallback model, rate limit, kiểm tra số/chữ Hán).
  - **CHƯA chạy:** gọi Gemini thật (không có khóa trong môi trường agent), giao diện trình duyệt, đăng nhập admin, `wrangler dev/deploy`, Worker với secret thật. Logic UI mới (`retranslate`, giữ mục chỉnh tay) chỉ được kiểm bằng `tsc` + đọc code, **chưa kiểm thử tương tác**.
- **Trạng thái deployment:** chưa merge, chưa deploy, chưa push (nếu chưa có yêu cầu).
- **Dang dở / rủi ro:** model Free tier còn khả dụng hay không **[CẦN XÁC MINH]**; `process.env.EMLEE_TRANS` trong Worker **[CẦN XÁC MINH]** (nếu rỗng, UI báo "Chưa cấu hình khóa Gemini"); `@google/genai` còn trong `package.json` nhưng không dùng; giới hạn tần suất là best-effort.
- **Bước tiếp theo đề xuất:** (1) Người dùng duyệt PR; (2) deploy theo DEPLOYMENT 7b; (3) thử với một sản phẩm thật và báo kết quả; (4) sau đó mới đánh P0-1 `Hoàn thành`.
- **Lưu ý cho AI tiếp theo:** đừng đưa nội dung đơn/khách vào bất kỳ request AI nào; giữ `SYSTEM_INSTRUCTION` đồng bộ với FEATURES B7; khi sửa API `translate_product_details` nhớ cập nhật cả `worker.ts` và `server.ts`.

### 2026-12-09 — Lập bộ tài liệu quản lý & chuyển giao dự án

- **Agent:** Claude Code. **Branch:** `docs/project-knowledge`. **Commit nền:** `a86be42` (`origin/emlee-local-deploy`).
- **Nhiệm vụ:** Khảo sát toàn bộ source + Git history và tạo tài liệu để các AI agent tiếp tục phát triển không mất bối cảnh.
- **Đã hoàn thành:**
  - Tạo: `AGENTS.md`, `CLAUDE.md`, `docs/PROJECT_CONTEXT.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `FEATURES.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`, `HANDOFF.md`.
  - Trước đó repo **không có** README/tài liệu nào (không có file nào để hợp nhất; ở `main` chỉ có `security_spec.md` về Firestore — không đụng tới).
- **File đã sửa:** chỉ thêm file tài liệu mới (liệt kê ở trên). **Không sửa** code ứng dụng, giao diện, database, cấu hình production.
- **Quyết định kỹ thuật & lý do:**
  1. **Lấy `origin/emlee-local-deploy` làm nền** cho branch tài liệu, vì `main` là bản Firebase/AI Studio cũ, thiếu Worker/Supabase; tài liệu mô tả `main` sẽ sai với production. *Người dùng chưa nêu rõ nhánh nền — cần xác nhận (TODO P1-4).*
  2. Tài liệu ghi **hiện trạng đã xác minh** và gắn **[CẦN XÁC MINH]** cho phần không thể kiểm từ repo (secret trên Cloudflare, quy trình deploy, schema Supabase của catalog).
  3. Không nhắc số điện thoại/giá trị cấu hình nhạy cảm; chỉ nêu tên Secrets.
- **Kết quả build/test (2026-12-09, máy local của agent):**
  - `npm install` → **lỗi ERESOLVE** (esbuild vs vite peer).
  - `npm install --legacy-peer-deps --no-package-lock` → thành công.
  - `npm run lint` (`tsc --noEmit`) → **không lỗi**.
  - `npm run build` (`vite build`) → **thành công** (1704 module; JS chính ≈ 434 kB, CSS ≈ 61 kB).
  - Không có test tự động. **Chưa** chạy `npm run dev`, chưa mở giao diện trình duyệt, chưa đăng nhập admin, chưa gửi đơn thử.
  - Production (chỉ đọc, không ghi): `/api/health` → `{"status":"ok"}`; `/api/catalog` → `meta.source="google_sheets"`, 21 sản phẩm, 4 danh mục, 0 collection; `/api/admin/session` và `/api/admin/orders` không token → 401.
- **Trạng thái deployment:** Không deploy. Không merge. Không push (nếu chưa được người dùng yêu cầu — xem trạng thái Git ở phần dưới).
- **Công việc còn dang dở / chưa làm:** Không thực hiện P0-1 (Gemini) theo đúng yêu cầu. Chưa đọc kỹ toàn bộ `AdminDashboard.tsx`, `server/googleOAuth.ts`, `googleDriveOAuth.ts`, `sheetsAdapter.ts`, `driveMediaService.ts` (OAuth/Sheets, chỉ Express). Mô tả chúng ở mức tổng quát.
- **Vấn đề chưa giải quyết (chi tiết trong [TODO.md](TODO.md)):**
  - P0-1 Secret Gemini tên `EMLEE_TRANS` ≠ biến code đọc `GEMINI_API_KEY`; lỗi Gemini bị nuốt.
  - P1-1 `npm install` hỏng, không lockfile.
  - P1-2 Bảng `emlee_catalog_state` + bucket không có migration; không backup trong repo.
  - P1-3 Quy trình deploy không có tài liệu.
  - P1-4 `main` lệch khỏi production.
- **Bước tiếp theo đề xuất:** (1) Người dùng xác nhận nhánh nền/merge strategy (P1-4) và duyệt PR tài liệu; (2) Làm P0-1 theo đúng tiêu chí hoàn thành; (3) Xử lý P1-1 rồi P1-2.
- **Lưu ý cho AI tiếp theo:**
  - Làm việc trên **`emlee-local-deploy`** (hoặc nhánh tách từ đó), đừng bắt đầu từ `main`.
  - Hai điểm vào backend (`worker.ts`, `server.ts`) lặp logic — sửa cả hai khi cần.
  - Trong Worker, trạng thái catalog nằm ở `/tmp` và được khôi phục từ Supabase mỗi request; mọi thao tác ghi phải theo `read…State → sửa → persist…State` (optimistic `revision`).
  - Đơn hàng trong production là **dữ liệu thật** — không xóa/sửa khi kiểm thử; không chạy `scripts/seed-supabase-catalog.ts` hay `import-firestore-catalog.mjs` trên production.
  - Mọi nội dung hero/liên hệ là hằng số trong `src/data/demoCatalog.ts`; không đổi khi chưa được yêu cầu.
  - Dùng `npm install --legacy-peer-deps --no-package-lock` cho tới khi P1-1 xong (để khỏi sinh lockfile ngoài ý muốn).

---

## Mẫu cho mục tiếp theo (sao chép lên đầu "Nhật ký bàn giao")

```markdown
### YYYY-MM-DD — <tên nhiệm vụ>
- **Agent:** <tên công cụ>. **Branch:** `...`. **Commit gần nhất:** `<sha>`.
- **Nhiệm vụ:** ...
- **Đã hoàn thành:** ...
- **File đã sửa:** ...
- **Quyết định kỹ thuật & lý do:** ...
- **Kết quả build/test:** lệnh → kết quả (nêu rõ cái gì CHƯA chạy).
- **Trạng thái deployment:** (chưa deploy / đã deploy — ngày, bởi ai, cách nào)
- **Dang dở / vấn đề chưa giải quyết:** ...
- **Bước tiếp theo đề xuất:** ...
- **Lưu ý cho AI tiếp theo:** ...
```
