# CHANGELOG — Lịch sử thay đổi Emlee Order

> Tổng hợp **chỉ từ Git history có thể xác minh** (`git log`). Mọi commit dưới đây nằm trên nhánh `emlee-local-deploy`; hai commit đầu và `2876670` ở `main`. Ngày theo ngày commit (author date). Không có tag/release. Nhóm "loại thay đổi" là phân loại của người viết tài liệu dựa trên thông điệp commit và file bị đổi — không phải của tác giả.
> Mục mới thêm **lên đầu** mục "Chưa phát hành".

## 2026-12-10 — Admin

- Lịch sử Gom hàng lưu qua Supabase. Admin có thể đồng bộ từng đợt cũ từ trình duyệt đã chốt.
- Phân trang 20 sản phẩm, thêm thùng rác đơn hàng 30 ngày và mục Gom hàng theo phân loại từ các đơn đã xác nhận.

## 2026-12-10 — Mô tả sản phẩm

- Chi tiết sản phẩm hiển thị một đoạn mô tả. Viết lại nội dung cho 34 món theo khẩu vị và kết cấu.

## 2026-12-10 — Mô tả khi nhập sản phẩm

- Form sản phẩm dùng một ô mô tả chi tiết. Nhập Drive hoặc HTML có thể gợi ý mô tả về vị và trải nghiệm ăn.

## 2026-12-11 — Gemini quá tải

- Nhập sản phẩm thử model dự phòng khi Gemini trả 502, 503 hoặc 504.

## 2026-12-11 — Emlee’s Picks

- Thêm Emlee’s Picks trước danh mục chính, dùng các món được đánh dấu thủ công trong admin.
- Picks hiển thị một hàng vuốt ngang. Danh mục chính có mũi tên và số trang.

## 2026-12-11 — Chọn nhanh Emlee’s Picks

- Bật hoặc tắt Picks trên từng dòng trong danh sách sản phẩm admin.

## Bộ lọc Emlee’s Picks

- Thêm bộ lọc Chỉ xem Emlee’s Picks trên danh sách sản phẩm admin.

## Hero và dải vàng

- Hero hiển thị tối đa ba món đầu theo thứ tự Emlee’s Picks.
- Dải vàng có chữ lớn hơn và hai sticker ở hai đầu trên màn hình rộng.

## Chưa phát hành

- Đồng bộ giá trong giỏ khi tải danh mục hoặc mở giỏ. Nếu giá đổi sát lúc gửi đơn, cập nhật giá để khách kiểm tra rồi gửi lại.

- Lịch sử Gom hàng hiển thị mã đơn và số lượng theo đơn cho từng phân loại.

- Gom hàng cho phép chọn từng phân loại trong đợt đang gom. Các món chưa chọn vẫn chờ gom ở đợt sau.


- Cho phép kéo thả hoặc dùng mũi tên để sắp xếp Emlee’s Picks trong admin.








- Nhánh `fix/gemini-model-3-5` (2026-12-10): đổi model dịch mặc định sang `gemini-3.5-flash-lite` vì `gemini-2.5-flash` trả 404 "no longer available to new users" khi chạy production.
- Nhánh `feature/gemini-translation` (2026-12-09), **chưa merge/deploy**:
  - **Tính năng mới:** dịch sản phẩm bằng Gemini ở backend (một request gom trường + SKU, JSON có cấu trúc), nút Dịch lại từng mục/toàn bộ, cache, cảnh báo mục cần kiểm tra, không ghi đè mục chỉnh tay.
  - **Bảo mật/ổn định:** đọc secret `EMLEE_TRANS`; giới hạn kích thước & tần suất; xử lý lỗi key/quota/timeout/JSON; chỉ gửi văn bản sản phẩm.
  - **Thay đổi kỹ thuật:** bỏ `@google/genai` khỏi đường gọi (dùng REST `fetch`); thêm `npm run test:translation` (21 kiểm tra offline).
  - **Giao diện:** mục "File HTML" đổi nút chọn tệp thành khung kéo-thả (vẫn bấm vào khung để chọn tệp được); chỉ nhận `.html`/`.htm`.
  - **Sửa lỗi:** lỗi Gemini không còn bị nuốt im lặng (tên secret `EMLEE_TRANS` trước đây không được code đọc).
- Nhánh `docs/project-knowledge` (2026-12-09): thêm bộ tài liệu dự án (`AGENTS.md`, `CLAUDE.md`, `docs/*`). Không đổi code ứng dụng. Chưa merge, chưa deploy.

## Nhánh `emlee-local-deploy` (code production)

### 2026-12-09

**Tính năng mới**
- `4b5a0d7` Lưu đơn hàng khách đặt vào Supabase và hiển thị trong Admin (`server/onlineOrders.ts`, migration `202612090001_orders.sql`, `useOrders.ts`).
- `a86be42` Phân trang catalog storefront sau 3 hàng (`ProductGrid.tsx`).
- `18ca0bc` Lưu catalog và ảnh vào Supabase (`server/supabaseCatalogStorage.ts`, `scripts/seed-supabase-catalog.ts`).
- `0302f58` Thêm Cloudflare Worker phục vụ storefront và admin (`worker.ts`, `wrangler.jsonc`).
- `5afe581` Đưa các endpoint Express cho admin/storefront vào repo (`server.ts`, `server/*`).
- `53f26dc` Lưu các cập nhật storefront và admin để triển khai (commit lớn: Admin, đăng nhập Google, nhập sản phẩm, cấu hình giá, v.v.).

**Cải tiến giao diện / nội dung**
- `3bcc051` Cập nhật nhãn Facebook group và hướng dẫn order.
- `dd27273` Dùng ngôi sao scrapbook làm đường phân cách hero.
- `1016ef2` Giữ sticker và tagline hero chuyển động nhẹ.
- `bd94719` Làm dịu phần giới thiệu hero và nút mua sắm.
- `1e32e5e` Cập nhật tagline hero.
- `2d19a1e` Phóng to ảnh hero; làm mới nội dung đơn được copy.
- `d2f8a60` Cập nhật thương hiệu Emlee và hướng dẫn checkout.
- `d5e4573` Hiển thị đầy đủ giá trên mobile; cập nhật tagline.
- `4cd8174`, `b94cdad` Dùng logo Emlee làm favicon (hiển thị đầy đủ logo Emlee Studio trên tab trình duyệt).

**Cải tiến Admin**
- `7e68566` Cải thiện bản nháp tên sản phẩm tiếng Việt và bước xem lại (`productTranslation.ts`, `productSourceDetails.ts`, `ImageImportPanel.tsx`).

**Sửa lỗi / hiệu năng**
- `52e8670` Khôi phục media catalog với mức đồng thời có giới hạn (`transferMedia` xử lý 6 ảnh/lần).

**Thay đổi kỹ thuật**
- Chuyển lưu trữ từ Firebase Firestore sang Supabase; thêm Cloudflare Worker; bỏ file Firestore (`firestore.rules`, `firebase-applet-config.json`, `src/firebase.ts`, `security_spec.md`, `bun.lock`) khỏi nhánh này (xem so sánh với `main`).

## Nhánh `main` (bản AI Studio / Firestore cũ)

### 2026-12-08
- `2876670` (`linkaylin114`) `feat(admin)`: thêm quản lý catalog bằng Firestore và tải ảnh lên. *(chỉ có ở `main`; `emlee-local-deploy` không chứa commit này)*
- `df77908` `chore`: thêm assets cho AI Studio.
- `ffe292a` Initial commit.

## Ghi chú về độ chính xác

- Hầu hết commit ngày 2026-12-09 do một tác giả ("Thao Ly") tạo; thông điệp commit ngắn nên **mô tả chi tiết từng commit ngoài phần suy ra từ file đổi là không có**. Với commit lớn (`53f26dc`) chỉ ghi nhận ở mức tổng quát.
- Không có thông tin phiên bản (`package.json` giữ `0.0.0`) và không có ghi nhận ngày deploy trong Git — ngày deploy **[CẦN XÁC MINH]**.
