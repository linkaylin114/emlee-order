# PROJECT_CONTEXT — Bối cảnh dự án Emlee Order

> Nguồn: source code nhánh `emlee-local-deploy` (commit `a86be42`), Git history, và kiểm tra API công khai của production ngày 2026-12-09.
> Phần "Quyết định sản phẩm" chỉ ghi những gì **thể hiện trong code/copy**; ý định kinh doanh chưa có trong repo được đánh dấu **[CẦN XÁC MINH]**.

## 1. Mục đích và định hướng

Emlee Order là website của một **tiệm nhỏ gom order** bánh kẹo, socola, đồ ăn vặt **nội địa Trung** (tuyển chọn theo mùa). Trang chủ hiện chạy chủ đề **"Tết Collection 2027"** (xem `index.html`, `src/data/demoCatalog.ts`).

Website cho phép:
- Khách xem catalog, chọn phân loại (hương vị/quy cách), thêm giỏ và **gửi đơn** lên hệ thống.
- Chủ shop đăng nhập **Admin** để xem/cập nhật đơn và quản lý sản phẩm, danh mục, công thức giá.

Giọng điệu thương hiệu: thân thiện, dí dỏm, kiểu "tiệm nhỏ" (ví dụ: "Tiệm nhỏ, đồ ngon, niềm vui to.", "Hôm nay thèm món gì ta?", "Đi sắm Tết thôi!").

Website **đang hoạt động thực tế** tại https://emlee-order.linkaylin411.workers.dev/ (kiểm tra 2026-12-09: `/api/health` trả `{"status":"ok"}`; `/api/catalog` trả 21 sản phẩm, 4 danh mục).

## 2. Đối tượng sử dụng

| Nhóm | Mô tả | Truy cập |
| --- | --- | --- |
| Khách hàng | Người Việt mua bánh kẹo nội địa Trung; giao diện tiếng Việt, thiết kế ưu tiên mobile | Công khai, không cần tài khoản |
| Chủ shop/Admin | Người vận hành (danh sách email nằm trong secret `ADMIN_GOOGLE_EMAILS`) | `/admin`, đăng nhập Google |

Số lượng người dùng, tỷ lệ mobile: **[CẦN XÁC MINH]** (repo không có analytics).

## 3. Mô hình hoạt động (như thể hiện trong code)

1. Chủ shop nhập hàng từ nguồn Trung Quốc (trang sản phẩm kiểu Tmall/Taobao; code có xử lý tên file ảnh Tmall và dịch cụm từ Trung→Việt).
2. Giá bán đề xuất được **tính từ giá nhân dân tệ + cân nặng** (công thức tại `src/utils/sellingPriceEstimate.ts`): `tiền hàng = CNY × tỷ giá`, cộng `phí ship = kg × phí/kg`, cộng `lãi` (hai mức theo ngưỡng). Mặc định: tỷ giá 4.100, ship 50.000 đ/kg, ngưỡng 50.000 đ, lãi 15.000/20.000 đ. Các mức này chỉnh được ở Admin → "Cấu hình giá".
3. Khách gửi đơn trên web → đơn lưu vào Supabase với trạng thái **Chờ xác nhận / Chưa thanh toán**, phí ship = 0.
4. Web **không thanh toán online** (không có cổng thanh toán trong code). Sau khi gửi đơn, khách được hướng dẫn **copy nội dung đơn và nhắn Emlee qua Facebook/Zalo** để chốt đơn. Chủ shop xác nhận, cập nhật phí ship, trạng thái đơn và thanh toán thủ công trong Admin.
5. Thời gian hàng về hiển thị trên site: **10–15 ngày** (copy trong `demoCatalog.ts`).

Kênh liên hệ (Facebook cá nhân, Group "Gom Order Emlee", Zalo/hotline) được định nghĩa trong `DEMO_SETTINGS` tại `src/data/demoCatalog.ts`. Không lặp số điện thoại ở tài liệu này.

## 4. Chức năng phía khách hàng

Xem chi tiết và trạng thái trong [FEATURES.md](FEATURES.md). Tóm tắt: hero + banner Tết, thanh danh mục, tìm kiếm không dấu, lọc thương hiệu, sắp xếp, lưới sản phẩm phân trang (3 hàng/trang), modal chi tiết (phân loại, ảnh), giỏ hàng lưu `localStorage`, form thông tin giao hàng, gửi đơn, modal thành công (copy mã/nội dung đơn, nút nhắn Facebook/Zalo), hướng dẫn order, footer liên hệ.

## 5. Chức năng phía Admin

Tổng quan, Đơn hàng (danh sách + chi tiết + cập nhật trạng thái/ship/ghi chú), Sản phẩm (tạo/sửa, ẩn/hiện, tồn kho theo phân loại, ảnh, nhập từ HTML/Google Drive, dịch tự động), Danh mục, Cấu hình giá.

## 5b. Luồng nghiệp vụ chính

```mermaid
sequenceDiagram
  participant K as Khách
  participant W as Website (React)
  participant API as Worker /api/orders
  participant DB as Supabase emlee_orders
  participant A as Admin (chủ shop)
  K->>W: Chọn sản phẩm, thêm giỏ (localStorage)
  K->>W: Điền thông tin, bấm gửi đơn (requestId UUID)
  W->>API: POST /api/orders {requestId, customer, items[productId, variantId, qty, priceVnd]}
  API->>API: Kiểm tra giá/tồn kho với catalog phía server
  API->>DB: Lưu đơn (idempotent theo request_id)
  API-->>W: Đơn (mã EML-YYMMDD-XXXXXXXXXXXX)
  K->>K: Copy nội dung đơn, nhắn Emlee qua Facebook/Zalo
  A->>API: GET /api/admin/orders (Bearer Firebase token)
  A->>API: PATCH cập nhật trạng thái / phí ship / ghi chú
```

## 6. Hiện trạng phát triển (tại 2026-12-09)

- Storefront và Admin **hoạt động trên production** (xác minh gián tiếp qua API công khai; chưa kiểm thử giao diện/đăng nhập admin trong nhiệm vụ này).
- Đơn hàng lưu ở Supabase từ commit `4b5a0d7`; catalog lưu dạng snapshot ở Supabase từ `18ca0bc`.
- Dịch tự động bằng Gemini: **đã có code nhưng chưa xác nhận tích hợp/kiểm thử thành công** (xem [TODO.md](TODO.md) P0-1).
- Không có test tự động, không có CI trong repo.
- Mọi lịch sử phát triển nằm trong 19 commit ngày 2026-12-08/09 (xem [CHANGELOG.md](CHANGELOG.md)).

## 7. Quyết định sản phẩm quan trọng (suy ra từ code/copy)

| Quyết định | Căn cứ |
| --- | --- |
| Không có tài khoản khách; đặt đơn không cần đăng nhập | `POST /api/orders` công khai, chỉ kiểm Origin |
| Chốt đơn qua tin nhắn Facebook/Zalo, không thanh toán online | Copy "Nhớ copy đơn nhắn Emlee để chốt nhanh gọn lẹ nhé!" (`Footer.tsx`), `OrderSuccessModal.tsx` |
| Chỉ chủ shop (whitelist email Google) vào được Admin | `ADMIN_GOOGLE_EMAILS` + kiểm tra provider `google.com` |
| Giá phía server là chuẩn; giá giỏ hàng lệch sẽ bị từ chối (HTTP 409) | `server/onlineOrders.ts` |
| Mỗi đơn idempotent theo `requestId` để tránh trùng khi bấm lại | `server/onlineOrders.ts` + khóa chính `request_id` |
| Ảnh sản phẩm tối đa 1 MB, JPEG/PNG/WebP (tải từ máy) | `server/catalogEditorMedia.ts`, `ProductEditor.tsx` |
| Chuyển từ Firebase Firestore (AI Studio) sang Supabase + Cloudflare Workers | Lịch sử Git `18ca0bc`, `0302f58`; bản Firestore cũ chỉ còn trong lịch sử (`2876670`) |
| Dịch sản phẩm Trung→Việt có sẵn từ điển cục bộ làm phương án dự phòng | `src/components/admin/productSourceDetails.ts` |

**[CẦN XÁC MINH]**: chiến lược giá/hoa hồng ngoài công thức trên, kế hoạch sau mùa Tết 2027, việc dùng tên miền riêng.
