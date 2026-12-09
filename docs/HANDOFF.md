# HANDOFF — Chuyển giao giữa các AI coding agent

> **File này phải được cập nhật sau MỖI nhiệm vụ.** Thêm mục mới lên đầu phần "Nhật ký bàn giao", giữ mục "Trạng thái hiện tại" luôn đúng.
> Quy tắc: không ghi "hoàn thành" nếu chưa có căn cứ kiểm thử; không ghi secret.

## Trạng thái hiện tại (tóm tắt nhanh)

| Mục | Giá trị |
| --- | --- |
| Cập nhật lần cuối | 2026-12-09 |
| Branch làm việc | `docs/project-knowledge` (tạo từ `origin/emlee-local-deploy`) |
| Commit nền | `a86be42` "Paginate the storefront catalog after three rows" |
| Nhánh chứa code production | `emlee-local-deploy` (**không phải** `main`) |
| Production | https://emlee-order.linkaylin411.workers.dev/ — `/api/health` ok, `/api/catalog` 21 sản phẩm (kiểm tra 2026-12-09) |
| Nhiệm vụ kế tiếp chính | TODO **P0-1** — tích hợp Gemini Free tier (chưa bắt đầu) |
| Deploy | Không deploy trong nhiệm vụ gần nhất |

## Nhật ký bàn giao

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
