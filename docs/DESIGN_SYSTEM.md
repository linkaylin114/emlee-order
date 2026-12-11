# DESIGN_SYSTEM — Hệ thống giao diện Emlee Order

> **Trích xuất từ giao diện và source hiện tại** (`src/index.css`, `index.html`, `src/components/**`). Đây là tài liệu **mô tả**, không phải thiết kế mới. **Không đổi nhận diện thương hiệu khi chưa được người dùng yêu cầu.**
> Lưu ý thực tế: dự án **chưa có thư viện component/token tập trung**. Phần lớn style là class Tailwind với màu hex trực tiếp. Tài liệu này ghi lại các giá trị đó để agent dùng lại cho nhất quán.

## 1. Brand identity

- **Tên hiển thị:** "emlee order." (tiêu đề tab: "emlee order. — Tết Collection 2027 · Bánh Kẹo & Socola Nội Địa Trung"). Wordmark: chữ **emlee** đậm + **order** chữ script Pacifico nghiêng (xem `Header.tsx`, `AdminWorkspace.tsx`).
- **Favicon:** `public/emlee-studio-favicon.svg` (commit `b94cdad`, `4cd8174`).
- **Tagline:** "Tiệm nhỏ, đồ ngon, niềm vui to." (và các biến thể hero trong `demoCatalog.ts`).
- **Phong cách:** *scrapbook / giấy thủ công* — nền giấy kem có hạt mịn, dải sọc xanh pastel/hồng, nét chỉ khâu (stitch) đứt đoạn, sticker và ngôi sao nhỏ, highlight kiểu bút dạ (`src/components/ScrapbookMotifs.tsx`, `HeroBanner.tsx`).
- **Tông cảm xúc:** ấm, ngọt, dí dỏm; **bo góc nhỏ, ít bóng đổ** (không dùng card bo tròn lớn kiểu SaaS).

## 2. Color palette

Token khai báo trong `@theme` của `src/index.css` (một số trùng giá trị, có token alias):

| Token / vai trò | Hex | Dùng cho |
| --- | --- | --- |
| `--color-cocoa` / `--color-espresso` (chữ & nút chính) | `#902E25` | Chữ chính, nút chính, viền nhấn, overlay modal (`/45–/50`) |
| `--color-cocoa-dark` / `--color-espresso-dark` | `#57201E` | Hover nút chính, chữ rất đậm |
| `--color-cocoa-muted` / `--color-espresso-muted` | `#795149` | Chữ phụ |
| `--color-paper-cream` | `#FAF3E7` | Nền trang, header sticky, toast |
| `--color-paper-white` | `#FFF8ED` | Ô nhập liệu, nền nhạt |
| `--color-buttermilk` (thực tế là hồng pastel) | `#F5B6C4` | Thanh thông báo trên cùng, hover, badge, highlight |
| `--color-stripe-blue` / `--color-pastel-blue` | `#B5D1EE` | Dải sọc xanh, highlight xanh |
| `--color-dusty-blue` | `#5278A6` | Điểm nhấn xanh |

Hex dùng trực tiếp trong component (không có token):

| Hex | Vai trò |
| --- | --- |
| `#642D29` | Chữ nâu đậm (rất phổ biến) |
| `#79544D` | Chữ phụ (nhãn, ghi chú) |
| `#A6251C` | **Giá tiền** (màu đỏ nhấn) |
| `#B42318` | Lỗi |
| `#2D211E` | Tiêu đề sản phẩm |
| `#493A35`, `#6F5C55` | Chữ/viền trung tính trên thẻ sản phẩm |
| `#FCFAF4` | Nền thẻ sản phẩm |
| `#F8D8E2`, `#F8DCE4` | Hồng nhạt (badge) |
| `#F7E2B0` | Vàng bơ (highlight tiêu đề hero) |
| `#85ACCF`, `#C4D8EB` | Xanh phụ |
| `#FBF3E6` | Nền sọc |

**Admin** dùng bảng màu riêng, ấm và trung tính hơn: nền `#f7f1ea`, sidebar `#3b281e` chữ `#fff7ed`, viền `#e5d7c9`, chữ `#412e24`/`#43302E`, nhấn `#f6be9b`, input `#fffdf9` viền `#ddcbbd`.

Meta `theme-color`: `#FDF9F0`. `<body>` trong `index.html`: `bg-[#FDF9F0] text-[#4A2511]` (hơi lệch so với `#FAF3E7`/`#902E25` trong CSS — **[CẦN XÁC MINH]** có chủ ý không).

## 3. Typography

- **Sans (toàn site):** *Be Vietnam Pro* (400/500/600/700/800, nghiêng 400/600) — hỗ trợ tốt tiếng Việt. Tải từ Google Fonts trong `index.html`.
- **Script (điểm nhấn):** *Pacifico*, lớp `.font-script` / `.font-editorial` (đặt `font-weight:400; font-style:normal`).
- Tiêu đề: `font-bold`/`font-extrabold`; tiêu đề chính dùng `.headline-balance` (`text-wrap: balance`).
- Giá/số: lớp `.price-num` (`font-variant-numeric: tabular-nums`).
- Cỡ chữ thường gặp: thẻ sản phẩm `13.5px`→`15px` (tên), `14.5px`→`16px` (giá); chú thích `11–12px`; tiêu đề trang admin `text-2xl`→`28px`/`text-3xl`.

## 4. Spacing & layout

- Container: `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`.
- Header sticky cao `h-14 sm:h-16`; thanh thông báo trên cùng không sticky (để header mobile gọn).
- Khoảng cách phổ biến: lưới `gap-3 sm:gap-5`; padding thẻ `p-3 sm:p-3.5`; `scroll-mt-24` cho anchor.
- Neo điều hướng: `#catalog`, `#order-guide`, `#contact`, `#top`.

## 5. Border radius

Rất nhỏ, đặc trưng của thương hiệu: `rounded-[2px]`/`[3px]` (huy hiệu, icon nhỏ), **`rounded-[4px]`** (nút, input — dùng nhiều nhất), `rounded-[5px]` (thẻ, toast), `[6px]`, `rounded-t-[8px]` (modal bottom sheet), `rounded-full` (chấm, nút tròn). Admin dùng `rounded-lg`/`rounded-xl` (lớn hơn storefront).

## 6. Components

### Nút
- **Chính:** `h-11 px-4 bg-[#902E25] text-[#FAF3E7] hover:bg-[#57201E] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors` + `focus-visible:outline-2 focus-visible:outline-offset-2`.
- **Phụ/phân trang:** `rounded-md border border-[#902E25]/25 px-3 py-2 text-sm font-semibold text-[#902E25] hover:bg-[#F5B6C4]/40 disabled:opacity-40`.
- **Icon (menu):** `w-10 h-10 text-[#902E25] hover:bg-[#F5B6C4]/70 rounded-[4px]`.

### Form
- Ô nhập storefront: `h-11`, nền `#FFF8ED`, viền `#902E25/22`, `rounded-[4px]`, placeholder `#795149/80`. Nhãn kèm "(không bắt buộc)" khi tùy chọn.
- Admin: `rounded-lg border border-[#ddcbbd] bg-[#fffdf9] px-3 py-2`, nhãn `font-semibold`, chú thích `text-xs text-[#715648]`.
- Số tiền VNĐ dùng `VndInput` (`src/components/admin/VndInput.tsx`).

### Card sản phẩm (`ProductCard.tsx`)
`article` nền `#FCFAF4`, viền `#493A35/16`, hover viền `#CE8295` + nhấc `-translate-y-0.5`, `rounded-[5px]`. Ảnh vuông 1:1 (`aspect-square`, `object-cover`, hover `scale-[1.03]`). Thân: thương hiệu (nhỏ) + badge → tên (tối đa 2 dòng) → giá (`#A6251C`) → số phân loại → nút.

### Lưới sản phẩm (`ProductGrid.tsx`)
`grid-cols-2` mặc định; `md:3`, `lg:4`, `xl:5` cột. Phân trang theo **3 hàng/trang** (`pageSize = cột × 3`), tính bằng `matchMedia` (≥48rem: 3, ≥64rem: 4, ≥80rem: 5).

### Modal / drawer / popup
- Overlay `fixed inset-0 z-50` nền `#902E25/45–50`; có `role="dialog"` + `aria-modal="true"`.
- Chi tiết sản phẩm: bottom sheet trên mobile (`items-end`), căn giữa từ `sm:`.
- Giỏ hàng: drawer bên phải (`justify-end`).
- Khi mở overlay, `document.body.style.overflow='hidden'` (quản lý tập trung trong `App.tsx`).

### Thông báo (toast)
Góc phải dưới (`bottom-16 md:bottom-6 right-4 z-40`), nền `#FAF3E7`, viền `#902E25`, `rounded-[5px]`, biểu tượng ô hồng `#F5B6C4`. Tin nhắn thành công/copy dùng văn phong thân thiện ("Đã copy đơn nháp!").

### Họa tiết dùng chung (`index.css`, `ScrapbookMotifs.tsx`)
`.hero-paper` (nền giấy có hạt + 2 vệt màu hồng/xanh góc), `.hero-stitch`, `.hero-paper-dot-*`, `.hero-sticker` (nhấp nhô), `.hero-tagline-float`, `.emlee-stripes-band` (sọc xanh), `.emlee-stripes-yellow-white` (sọc hồng), `.emlee-stripes-brown-yellow` (sọc nâu–hồng), `.highlight-butter` / `.highlight-blue` / `.hero-title-highlight` (highlight bút dạ), `.scrapbook-sheet`, `.no-scrollbar`, `.hero-hover-frame`.

## 7. Responsive

- Tailwind breakpoint mặc định: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.
- Thiết kế **mobile trước**: có `MobileCartBar` (thanh giỏ dưới cùng, chỉ mobile), menu hamburger dưới `md`, giá luôn hiển thị đầy đủ trên mobile (commit `d5e4573`), thanh danh mục cuộn ngang ẩn scrollbar.
- Admin: sidebar dọc từ `lg`, trên mobile thành thanh menu ngang bọc dòng.
- Mốc kiểm tra gợi ý: 375 px, 768 px, ≥1280 px.

## 8. Icon

Chỉ dùng **`lucide-react`** (ví dụ `Menu, Search, ShoppingBag, X, Check, RefreshCw, LayoutDashboard, ClipboardList, Package, Layers, Calculator`). Họa tiết trang trí (sao, sticker) là SVG tự vẽ trong `ScrapbookMotifs.tsx`. Không trộn bộ icon khác.

## 9. Animation & trợ năng

- Chuyển động nhẹ: sticker/tagline hero "thở", hover nhấc thẻ. Tất cả bọc trong `@media (prefers-reduced-motion: no-preference)`; có khối `prefers-reduced-motion: reduce` tắt animation. **Giữ nguyên.**
- Giữ `focus-visible:outline-2` (màu `#902E25`), `aria-label` tiếng Việt, `role="status"` cho trạng thái tải.

## 10. Văn phong nội dung

- Tiếng Việt, xưng hô gần gũi: "nha", "nhé", "ta", "Emlee" (xưng ngôi thứ ba về shop). Ví dụ: "Đi sắm Tết thôi!", "Hôm nay thèm món gì ta?", "Hàng mới lên kệ!", "Gợi ý từ Emlee", "bạn chạm vào khung bên dưới để chọn và copy thủ công nha".
- Thuật ngữ: **"order"**, **"gom order"**, **"phân loại"** (variant), **"đơn nháp"** (bản copy đơn), **"nội địa Trung"**.
- Tiền tệ: định dạng do `formatVnd` (`src/utils/format.ts`) — số nguyên làm tròn + ký hiệu `₫` ngay sau số (không cách); luôn hiển thị VNĐ. Dạng chính xác của dấu phân cách theo `vndFormatter` trong file đó.
- Lỗi: ngắn, lịch sự, hướng dẫn bước tiếp theo ("Vui lòng làm mới trang và thêm lại sản phẩm."). Admin: giọng trung tính, rõ ràng, không đùa.
- Nội dung do chủ shop sở hữu (hero, thông tin liên hệ, hướng dẫn order, chính sách) — **không tự đổi khi chưa được yêu cầu.**
