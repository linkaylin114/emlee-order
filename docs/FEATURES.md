# FEATURES — Chức năng hiện tại của Emlee Order

> Nhánh `emlee-local-deploy` @ `a86be42`. Nhãn trạng thái:
> - ✅ **Đã triển khai** — có code hoàn chỉnh và/hoặc có căn cứ đang chạy ở production; *chưa nghĩa là đã kiểm thử tự động* (repo không có test).
> - 🔶 **Triển khai, chưa kiểm thử/xác nhận** — có code nhưng chưa có bằng chứng chạy thành công.
> - 🚧 **Đang phát triển** — dang dở.
> - 📝 **Dự kiến** — chưa có code.
>
> "Căn cứ kiểm chứng" = những gì tôi thật sự đã kiểm tra (đọc code, `tsc`, `vite build`, gọi API công khai 2026-12-09). **Chưa chạy giao diện trình duyệt hay đăng nhập admin** trong nhiệm vụ lập tài liệu này.

## A. Phía khách hàng (Storefront)

### A1. Xem catalog, tìm kiếm, lọc, sắp xếp — ✅
- **Mục đích:** Khách tìm món nhanh.
- **Luồng:** Tải `/api/catalog` → chọn danh mục (thanh `CatalogToolbar`) → tìm kiếm (không dấu, `normalizeVietnamese`) → lọc thương hiệu → sắp xếp (Gợi ý / Mới / Giá tăng / Giá giảm).
- **File:** `src/App.tsx`, `src/components/CatalogToolbar.tsx`, `ProductGrid.tsx`, `ProductCard.tsx`, `ProductImage.tsx`, `src/utils/format.ts`.
- **Dependencies:** `GET /api/catalog`.
- **Giới hạn:** Nếu `/api/catalog` lỗi, hiển thị trạng thái lỗi và nút thử lại (`RefreshCw`); không có cache offline. Phân trang cố định 3 hàng/trang (`a86be42`).
- **Kiểm chứng:** API trả 21 sản phẩm / 4 danh mục (2026-12-09); giao diện chưa kiểm thử.

### A2. Chi tiết sản phẩm — ✅
- Modal chọn phân loại (hương vị/quy cách), xem ảnh, giá, thông tin (xuất xứ, hạn dùng, bảo quản), thêm giỏ. **File:** `ProductDetailModal.tsx`. Giới hạn: hiển thị phụ thuộc dữ liệu admin nhập.

### A3. Giỏ hàng — ✅
- Lưu `localStorage` (`emlee_order_cart_v1`, `emlee_order_note_v1`), giới hạn 1–99/mục, kiểm tra dữ liệu khi đọc lại. **File:** `src/hooks/useCart.ts`, `CartDrawer.tsx`, `MobileCartBar.tsx`, `Header.tsx`.
- **Giới hạn:** giá trong giỏ có thể cũ; server từ chối nếu lệch (khách phải làm mới trang). Giỏ không đồng bộ giữa thiết bị.

### A4. Gửi đơn — ✅ (đang chạy; xác minh bằng đơn thử thật: **[CẦN XÁC MINH]**)
- **Luồng:** Điền Họ tên + SĐT (bắt buộc), Facebook/Zalo, địa chỉ, ghi chú → gửi `POST /api/orders` với `requestId` UUID → nhận mã đơn `EML-YYMMDD-XXXXXXXXXXXX`.
- **File:** `CartDrawer.tsx`, `src/hooks/useOrders.ts` (`submitOrder`), `server/onlineOrders.ts`, `worker.ts`.
- **Dependencies:** Supabase bảng `emlee_orders`.
- **Hành vi đã xác minh trong code:** idempotent; kiểm tra tồn kho/giá; ≤ 50 dòng; SĐT 9–12 chữ số; phí ship ban đầu 0; không thu tiền online.
- **Giới hạn:** Không có email/thông báo đẩy cho chủ shop khi có đơn mới (chủ shop xem trong Admin, poll 30 giây). Không có chống spam/captcha/rate-limit ngoài kiểm Origin.

### A5. Copy đơn & liên hệ chốt đơn — ✅
- Tạo nội dung đơn (`formatDraftOrderMessage`), nút copy có phương án dự phòng khi trình duyệt chặn clipboard, nút nhắn Facebook/Zalo. **File:** `OrderSuccessModal.tsx`, `CartDrawer.tsx` ("Copy đơn nháp"), `src/utils/format.ts`.
- **Giới hạn:** Liên hệ lấy từ hằng số `DEMO_SETTINGS` trong code (đổi phải sửa code + deploy, không có UI sửa).

### A6. Hero, hướng dẫn order, footer — ✅
- Banner Tết, 4 bước order, thông tin liên hệ/chính sách. **File:** `HeroBanner.tsx`, `Footer.tsx`, `ScrapbookMotifs.tsx`, `src/index.css`. Nội dung ở `src/data/demoCatalog.ts`.
- **Lưu ý:** `CollectionsStrip` có ở `main` nhưng **đã bị xóa** ở nhánh này.

## B. Phía Admin (`/admin`)

### B1. Đăng nhập Google — ✅
- Firebase Google popup; server kiểm whitelist email. **File:** `AdminAccess.tsx`, `worker.ts` (`authenticate`), `server/adminAuth.ts`. Chi tiết: [ARCHITECTURE.md](ARCHITECTURE.md#8-authentication-và-authorization).
- **Giới hạn:** không phân vai trò; đăng xuất/hết phiên xử lý ở client Firebase. Đăng nhập thực tế chưa kiểm thử trong nhiệm vụ này.

### B2. Tổng quan & quản lý đơn hàng — ✅
- Xem đơn gần đây, danh sách, chi tiết; cập nhật `order_status`, `payment_status`, phí ship (tự tính lại tổng), ghi chú nội bộ. Tự làm mới 30 giây và khi focus tab. **File:** `AdminDashboard.tsx`, `AdminOrderDetail.tsx`, `OrderStatusBadge.tsx`, `src/hooks/useOrders.ts`, `server/onlineOrders.ts`.
- **Dependencies:** Supabase `emlee_orders`; optimistic lock `revision` (409 nếu xung đột).
- **Giới hạn:** Không xóa đơn, không lọc/tìm kiếm phía server (tải toàn bộ đơn, 500/lần), không xuất Excel/CSV. Dashboard có thể hiển thị số liệu tổng hợp — **[CẦN XÁC MINH]** từng chỉ số tính thế nào (chưa đọc kỹ `AdminDashboard.tsx` ~700 dòng).

### B3. Quản lý sản phẩm — ✅
- Tạo sản phẩm mới (`create`), sửa sản phẩm tạo tay (`save_manual`), ghi đè sản phẩm nguồn (`save`), ẩn/hiện, tồn kho theo phân loại, nhiều phân loại (≤ 100), giá, ảnh, danh mục, badge, thứ tự. **File:** `AdminCatalog.tsx`, `ProductEditor.tsx`, `VndInput.tsx`, `server/standaloneCatalog.ts`, `server/manualCatalog.ts`.
- **Giới hạn:** ảnh tải từ máy ≤ 1 MB, chỉ JPEG/PNG/WebP, không nén tự động. Không có tính năng xóa sản phẩm hẳn (chỉ ẩn) — **[CẦN XÁC MINH]** trong UI.

### B4. Nhập sản phẩm từ HTML / Google Drive — ✅ (cần kiểm thử thực tế với nguồn mới)
- **Luồng:** Admin chọn file HTML (≤ 20 MB) đã lưu từ trang sản phẩm, hoặc dán link thư mục Drive **công khai** → hệ thống liệt kê ảnh (`drive.google.com/embeddedfolderview`) và file HTML trong thư mục → trích ảnh/thông tin/phân loại → admin chọn ảnh, xem lại bản dịch → áp vào form sản phẩm. Hỗ trợ ước tính giá từ CNY + gram.
- **File:** `ImageImportPanel.tsx`, `htmlImageSources.ts`, `productSourceDetails.ts`, `productSourceVariants.ts`, `server/driveFolderImport.ts`.
- **Giới hạn:** thư mục phải công khai ("bất kỳ ai có liên kết"); đọc HTML qua `embeddedfolderview` có thể thay đổi theo Google; HTML ≤ 3 MB khi lấy từ Drive; ảnh Drive giữ dạng URL (không lưu bản sao); phụ thuộc định dạng trang nguồn (Tmall/Taobao) nên có thể trích thiếu.

### B5. Danh mục — ✅
- Thêm/sửa tên + mô tả (không trùng tên, ≤ 100/500 ký tự). **File:** `AdminCatalog.tsx`, `server/storeCategoryService.ts`, `src/data/storeCategories.ts`. Giới hạn: một số sản phẩm gốc được gán danh mục cứng theo ID trong `storeCategories.ts` (`selectedCategories`).

### B6. Cấu hình giá đề xuất — ✅
- 5 tham số (tỷ giá, ship/kg, ngưỡng, lãi dưới/trên ngưỡng), có ví dụ tính trực tiếp. Áp cho lần tính sau; giá đã lưu giữ nguyên. **File:** `PricingSettingsPanel.tsx`, `server/sellingPriceSettings.ts`, `src/utils/sellingPriceEstimate.ts`.

### B7. Dịch tự động nội dung sản phẩm (Trung → Việt) — 🔶
- **Hai lớp:** (1) từ điển cụm từ cục bộ ở client (`productSourceDetails.ts`, luôn chạy được); (2) gọi `translate_product_details` → Gemini qua `server/productTranslation.ts`, chỉ khi có `GEMINI_API_KEY`, có chữ Hán trong nội dung, timeout 12 s; lỗi bị nuốt → trả `translations: null` và client dùng lớp (1).
- **Trạng thái:** Code đã có từ trước (cải tiến tiêu đề: commit `7e68566`). **Người dùng đã lưu secret `EMLEE_TRANS` trên Cloudflare nhưng code đọc `GEMINI_API_KEY` → chưa khớp. Chưa xác nhận tích hợp Gemini Free tier thành công.** Xem [TODO.md](TODO.md) P0-1.
- **Giới hạn:** Free tier có giới hạn tốc độ/số lượt (**[CẦN XÁC MINH]** theo chính sách hiện hành của Google); chưa có thông báo lỗi rõ cho admin khi Gemini không phản hồi (im lặng dùng từ điển).

## C. Hệ thống / nền tảng

| # | Chức năng | Trạng thái | File chính | Ghi chú |
| --- | --- | --- | --- | --- |
| C1 | Lưu catalog + ảnh vào Supabase, khôi phục khi Worker khởi động | ✅ | `server/supabaseCatalogStorage.ts` | Bảng/bucket chưa có migration (TODO P1-2) |
| C2 | Lưu đơn Supabase, idempotent, optimistic lock | ✅ | `server/onlineOrders.ts`, `supabase/migrations/*` | |
| C3 | Hosting Cloudflare Workers + static assets | ✅ | `worker.ts`, `wrangler.jsonc` | |
| C4 | Express dev server | ✅ | `server.ts` | Có thêm route OAuth |
| C5 | Nguồn catalog "live" từ Google Sheets (OAuth, `server.ts`) | 🔶 | `server/googleOAuth.ts`, `sheetsAdapter.ts`, `catalogService.ts` | Không có trong Worker; dùng hiện nay hay không: **[CẦN XÁC MINH]** |
| C6 | Proxy ảnh qua Google Drive OAuth (`/api/catalog/media/...`) | 🔶 | `server/googleDriveOAuth.ts`, `driveMediaService.ts` | Chỉ Express; **[CẦN XÁC MINH]** còn dùng không |
| C7 | Script seed Supabase / import Firestore | ✅ (một lần) | `scripts/*` | Không chạy lại trên production nếu chưa được duyệt |

## D. Dự kiến (chưa có code)

- 📝 Tích hợp Gemini Free tier hoàn chỉnh cho dịch tự động (xem B7, TODO P0-1) — **chưa xác nhận**.
- 📝 Thông báo đơn mới cho chủ shop; xóa/lưu trữ đơn; xuất báo cáo; tìm kiếm/lọc đơn phía server; test tự động; CI; tên miền riêng. (Đề xuất, chưa có yêu cầu chính thức — xem [TODO.md](TODO.md).)

## E. Không có (đã xác minh)

Thanh toán online, tài khoản khách hàng, quản lý kho số lượng (chỉ còn hàng/hết hàng theo phân loại), mã giảm giá, email/SMS, đa ngôn ngữ giao diện, trang chi tiết sản phẩm có URL riêng (chi tiết là modal), phân quyền theo vai trò admin, test tự động.
