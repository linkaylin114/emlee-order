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

### A7. Emlee's Pick (gợi ý đầu trang) — 🔶
- **Mục đích:** Khách mới vào không bị rối; xem ngay vài món dễ chọn do shop đề xuất.
- **Luồng:** Dải ngang giữa hero và catalog, hiện tối đa 12 món có `is_featured = true`, món còn hàng xếp trước rồi theo `sort_order`. Mobile vuốt ngang; từ `sm` có nút mũi tên. Bấm thẻ mở modal chi tiết như lưới chính. Không có món nào được chọn thì section ẩn.
- **Chọn món:** Admin → Sản phẩm → sửa món → tick **"Emlee's Pick (gợi ý đầu trang chủ)"** (chính là ô "Món ngon nổi bật" trước đây, không đổi dữ liệu).
- **File:** `src/components/EmleePicks.tsx`, `src/App.tsx`, `src/components/admin/ProductEditor.tsx` (nhãn ô tick).
- **Kiểm chứng (2026-12-11):** lint, build; chạy local với dữ liệu demo, xem desktop và mobile 375 px, mở modal chi tiết từ thẻ. Chưa deploy, chưa xem với dữ liệu production.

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

### B7. Dịch tự động nội dung sản phẩm (Trung → Việt) bằng Gemini — 🔶 (đã code + kiểm thử offline; **chưa kiểm chứng trên production với khóa thật**)
- **Luồng:** Nhập từ file HTML (kéo-thả tệp vào khung hoặc bấm khung để chọn) / Drive → bấm **"Lấy thông tin & dịch sang tiếng Việt"** → tên, thương hiệu, xuất xứ, hạn dùng, bảo quản, mô tả ngắn/dài **và tên phân loại SKU** được gom vào **một request** `translate_product_details` → backend gọi Gemini (REST, `responseSchema` JSON) → bản nháp hiển thị cạnh bản gốc; checkbox và nút "Điền các trường đã chọn"/"Thêm phân loại đã chọn" **giữ nguyên**.
- **Bổ sung UI:** nút **Dịch lại** từng trường và từng phân loại; **Dịch lại toàn bộ**; trạng thái "Đang dịch bằng AI…"; nhãn **Đã chỉnh tay**; cảnh báo **Cần kiểm tra** khi còn chữ Hán, số liệu khác bản gốc hoặc AI báo chưa chắc.
- **Không ghi đè nội dung chỉnh tay:** "Dịch lại toàn bộ" và bấm lại nút "Lấy thông tin…" bỏ qua mục đã sửa tay (nếu nguồn không đổi); dịch lại **từng mục** chỉ thay thế sau khi admin xác nhận.
- **Cache:** (1) trình duyệt admin (`localStorage`, `emlee_translation_cache_v1`, ≤ 300 mục, 30 ngày); (2) bộ nhớ Worker (≤ 500 mục, 24 giờ). "Dịch lại" bỏ qua cache.
- **Quy tắc dịch** nằm ở `SYSTEM_INSTRUCTION` trong `server/productTranslation.ts` (tên ngắn gọn, giữ thương hiệu/số liệu/đơn vị, không thêm thông tin, báo mục chưa chắc). Server kiểm tra lại: còn chữ Hán hoặc thiếu số từ bản gốc → đánh dấu "cần kiểm tra".
- **Bảo mật:** khóa chỉ ở backend (secret `EMLEE_TRANS`; fallback `GEMINI_API_KEY` cho `.env` local); endpoint yêu cầu quyền admin; chỉ 7 trường sản phẩm + tên phân loại được gửi (không dữ liệu khách/đơn); giới hạn 20.000 ký tự, ≤ 100 phân loại; giới hạn tần suất 8 yêu cầu/phút/admin, 60/giờ/admin, 12/phút toàn hệ thống (theo từng isolate Worker — best effort); khi gặp 429 server tạm dừng gọi Gemini theo `Retry-After`.
- **Lỗi → thông báo tiếng Việt, dữ liệu gốc giữ nguyên, vẫn dùng bản nháp từ điển cục bộ:** chưa cấu hình khóa, khóa sai, hết quota, quá nhanh, timeout (20 s), JSON không hợp lệ, Gemini không khả dụng.
- **File:** `server/productTranslation.ts`, `worker.ts`, `server.ts`, `src/components/admin/AdminCatalog.tsx` (`translateProduct`), `ImageImportPanel.tsx`, `translationCache.ts`, `scripts/check-product-translation.ts`.
- **Model:** mặc định `gemini-3.5-flash-lite`, tự thử `gemini-2.5-flash-lite` nếu model không tồn tại (404); ghi đè bằng `GEMINI_PRODUCT_TRANSLATION_MODEL`. Model nào còn Free tier vào thời điểm deploy: **[CẦN XÁC MINH]**.
- **Giới hạn:** không dùng được hết Free tier nếu hạn mức Google thay đổi; giới hạn tần suất không chia sẻ giữa các isolate; chưa thử bằng khóa thật và giao diện thật (xem HANDOFF).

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

- 📝 Thông báo đơn mới cho chủ shop; xóa/lưu trữ đơn; xuất báo cáo; tìm kiếm/lọc đơn phía server; test tự động; CI; tên miền riêng. (Đề xuất, chưa có yêu cầu chính thức — xem [TODO.md](TODO.md).)

## E. Không có (đã xác minh)

Thanh toán online, tài khoản khách hàng, quản lý kho số lượng (chỉ còn hàng/hết hàng theo phân loại), mã giảm giá, email/SMS, đa ngôn ngữ giao diện, trang chi tiết sản phẩm có URL riêng (chi tiết là modal), phân quyền theo vai trò admin, test tự động.
