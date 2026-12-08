import type {
  CatalogPayload,
  CatalogProduct,
  CategoryRow,
  CollectionRow,
  ImageRow,
  ProductRow,
  RawSheetTables,
  SettingRow,
  SiteSettings,
  VariantRow,
} from '../types/catalog';

/**
 * Official Google Sheets Spreadsheet ID for Emlee Order Phase 2 integration.
 */
export const EMLEE_SPREADSHEET_ID = '1q2gWoyGQiAtSlpmAFRw3V_g82SvUtjnSJYQpPAZVWgc';

/**
 * DEMO DATA FLAG:
 * Clearly marked demonstration catalog for UI/UX verification in Phase 1.
 * Will be replaced by live Google Sheets tabs (PRODUCTS, VARIANTS, IMAGES,
 * CATEGORIES, COLLECTIONS, SETTINGS) in Phase 2.
 */
export const IS_DEMO_CATALOG = true;

export const DEMO_CATEGORIES: CategoryRow[] = [
  {
    category_id: 'cat_socola',
    slug: 'socola',
    name: 'Socola tuyển chọn',
    description: 'Nama chocolate, truffle Bỉ và socola tươi theo mùa.',
    sort_order: 1,
    is_active: true,
  },
  {
    category_id: 'cat_banh_quy',
    slug: 'banh-quy',
    name: 'Bánh quy & Bánh bơ',
    description: 'Bánh quy phô mai Nhật, bánh bơ Pháp và bánh lưỡi mèo.',
    sort_order: 2,
    is_active: true,
  },
  {
    category_id: 'cat_trai_cay_keo',
    slug: 'keo-trai-cay',
    name: 'Kẹo & Dâu sấy phủ kem',
    description: 'Dâu tây sấy lạnh phủ socola và các loại kẹo nội địa.',
    sort_order: 3,
    is_active: true,
  },
  {
    category_id: 'cat_an_vat',
    slug: 'do-an-vat',
    name: 'Đồ ăn vặt & Trà chiều',
    description: 'Bánh quế caramel, que bánh phủ socola và snack nội địa.',
    sort_order: 4,
    is_active: true,
  },
  {
    category_id: 'cat_qua_tang',
    slug: 'qua-tang-mua-le',
    name: 'Hộp quà theo mùa',
    description: 'Hộp quà gói ruy băng tuyển chọn cho dịp lễ và biếu tặng.',
    sort_order: 5,
    is_active: true,
  },
];

export const DEMO_COLLECTIONS: CollectionRow[] = [
  {
    collection_id: 'col_festive',
    slug: 'mua-le-hoi',
    name: 'Tết Collection 2027',
    season_label: 'Gom order Tết',
    banner_title: 'Tuyển chọn ngọt ngào cho mùa Tết',
    banner_subtitle: 'Những hộp bánh kẹo, socola và set quà nội địa Trung tuyển chọn cho dịp Tết.',
    sort_order: 1,
    is_active: true,
  },
  {
    collection_id: 'col_japan',
    slug: 'noi-dia-trung-hot',
    name: 'Nội địa Trung Hot',
    season_label: 'Hàng về 10–15 ngày',
    banner_title: 'Những món bánh kẹo nội địa Trung đang gây sốt',
    banner_subtitle: 'Bánh quy bơ, socola tươi và dâu sấy phủ kem được săn lùng nhiều nhất.',
    sort_order: 2,
    is_active: true,
  },
  {
    collection_id: 'col_europe',
    slug: 'an-vat-tra-chieu',
    name: 'Ăn vặt & Trà chiều',
    season_label: 'Nhâm nhi mỗi ngày',
    banner_title: 'Bánh quy caramel, socola viên & đồ ăn vặt',
    banner_subtitle: 'Đủ vị ngọt thanh, giòn rụm để lai rai cùng trà hoặc tiếp khách ngày Tết.',
    sort_order: 3,
    is_active: true,
  },
  {
    collection_id: 'col_bestseller',
    slug: 'ban-chay',
    name: 'Được yêu thích',
    season_label: 'Gợi ý từ Emlee',
    banner_title: 'Những món khách Emlee đặt lại nhiều nhất',
    banner_subtitle: 'Dễ thưởng thức, vị ngọt cân bằng, phù hợp làm quà tặng hoặc nhâm nhi mỗi ngày.',
    sort_order: 4,
    is_active: true,
  },
];

export const DEMO_SETTINGS: SettingRow[] = [
  { key: 'brand_name', value: 'Emlee Order', group: 'brand' },
  {
    key: 'brand_tagline',
    value: 'Tiệm nhỏ, đồ ngon, niềm vui to. Chuyên gom order bánh kẹo, socola và đồ ăn vặt nội địa Trung tuyển chọn.',
    group: 'brand',
  },
  {
    key: 'campaign_kicker',
    value: 'EMLEE ORDER · TẾT COLLECTION 2027',
    group: 'hero',
  },
  {
    key: 'hero_title',
    value: 'Tết này không lo đói, đã có Emlee lo!',
    group: 'hero',
  },
  {
    key: 'hero_subtitle',
    value:
      'Tết có thể thiếu người yêu, chứ bánh kẹo thì nhất định không được thiếu. Ghé Emlee sắm chút đồ ngon, ăn Tết cho trọn vị nha!',
    group: 'hero',
  },
  { key: 'hero_cta_label', value: 'Đi sắm Tết thôi!', group: 'hero' },
  {
    key: 'hero_image_url',
    value: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    group: 'hero',
  },
  {
    key: 'order_batch_note',
    value: 'Order bánh kẹo nội địa Trung tuyển chọn · Hàng về sau 10–15 ngày',
    group: 'policy',
  },
  { key: 'contact_facebook', value: 'facebook.com/thly1104', group: 'contact' },
  { key: 'contact_facebook_url', value: 'https://www.facebook.com/thly1104/', group: 'contact' },
  { key: 'contact_group', value: 'Group Gom Order Emlee', group: 'contact' },
  {
    key: 'contact_group_url',
    value: 'https://www.facebook.com/groups/1946030809601083',
    group: 'contact',
  },
  { key: 'contact_zalo', value: '0924627264', group: 'contact' },
  { key: 'contact_phone', value: '0924627264', group: 'contact' },
  {
    key: 'order_guide_step_1',
    value: 'Xem catalog, chọn hương vị, trọng lượng hoặc combo phù hợp và thêm vào giỏ.',
    group: 'order_guide',
  },
  {
    key: 'order_guide_step_2',
    value: 'Mở giỏ hàng, kiểm tra lại số lượng và thêm lời nhắn cho Emlee (nếu có).',
    group: 'order_guide',
  },
  {
    key: 'order_guide_step_3',
    value: 'Nhấn “Copy đơn gửi Emlee” và dán gửi qua Facebook hoặc Zalo của Emlee.',
    group: 'order_guide',
  },
  {
    key: 'order_guide_step_4',
    value: 'Emlee xác nhận đơn và thông báo ngay khi hàng về sau 10–15 ngày.',
    group: 'order_guide',
  },
];

export const DEMO_PRODUCTS: ProductRow[] = [
  {
    product_id: 'prod_01',
    slug: 'nama-chocolate-royce-hokkaido',
    name: 'Nama Chocolate Tuyển Chọn Hokkaido',
    brand: "Royce'",
    category_id: 'cat_socola',
    collection_ids: ['col_festive', 'col_japan', 'col_bestseller'],
    short_description: 'Socola tươi tan chảy với kem tươi Hokkaido và lớp bột cacao mịn.',
    description:
      'Dòng Nama Chocolate trứ danh từ Hokkaido được làm từ kem tươi nguyên chất kết hợp socola hảo hạng, mang lại kết cấu mềm mượt tan ngay đầu lưỡi. Mỗi hộp gồm 20 viên vuông vắn kèm nĩa gỗ tiện lợi, tặng kèm túi giữ nhiệt khi giao nội thành.',
    origin: 'Nhật Bản (Hokkaido)',
    shelf_life: '30 ngày kể từ ngày sản xuất',
    storage_note: 'Bảo quản lạnh dưới 10°C',
    badge_text: 'Bán chạy',
    is_featured: true,
    is_active: true,
    sort_order: 1,
    created_at: '2026-11-28',
  },
  {
    product_id: 'prod_02',
    slug: 'banh-quy-pho-mai-tokyo-milk-cheese',
    name: 'Bánh Quy Phô Mai Sữa & Bơ Pháp',
    brand: 'Tokyo Milk Cheese',
    category_id: 'cat_banh_quy',
    collection_ids: ['col_japan', 'col_bestseller'],
    short_description: 'Vỏ bánh quy bơ giòn rụm kẹp lớp socola trắng phô mai mặn béo cân bằng.',
    description:
      'Sự hòa quyện tinh tế giữa sữa Hokkaido, muối biển Guérande nước Pháp và phô mai Camembert. Lớp bánh mỏng giòn tan, nhân kem phô mai thơm béo nhẹ không ngấy — món bánh không thể thiếu trên bàn trà chiều.',
    origin: 'Nhật Bản (Tokyo)',
    shelf_life: '4–6 tháng',
    storage_note: 'Nơi khô ráo, thoáng mát dưới 25°C',
    badge_text: 'Chuyến mới',
    is_featured: true,
    is_active: true,
    sort_order: 2,
    created_at: '2026-11-27',
  },
  {
    product_id: 'prod_03',
    slug: 'socola-truffle-lindt-lindor',
    name: 'Socola Truffle Nhân Kem Mịn Bỉ & Thụy Sĩ',
    brand: 'Lindt Lindor',
    category_id: 'cat_socola',
    collection_ids: ['col_festive', 'col_europe', 'col_bestseller'],
    short_description: 'Vỏ socola mỏng giòn ôm trọn lõi ganache mềm mịn, đa dạng hương vị.',
    description:
      'Những viên truffle tròn trịa bọc giấy ánh kim tinh tế từ nhà làm socola Thụy Sĩ danh tiếng. Khi cắn qua lớp vỏ socola nguyên chất, phần nhân kem truffle tan chảy đậm đà hương cacao, hạt phỉ rang hoặc vani sữa.',
    origin: 'Thụy Sĩ / Ý',
    shelf_life: '8–10 tháng',
    storage_note: 'Bảo quản mát 16–20°C',
    badge_text: 'Mùa lễ hội',
    is_featured: true,
    is_active: true,
    sort_order: 3,
    created_at: '2026-11-26',
  },
  {
    product_id: 'prod_04',
    slug: 'dau-tay-say-lanh-phu-socola-rokkatei',
    name: 'Dâu Tây Sấy Lạnh Phủ Socola Trắng & Matcha',
    brand: 'Rokkatei',
    category_id: 'cat_trai_cay_keo',
    collection_ids: ['col_japan', 'col_bestseller'],
    short_description: 'Trái dâu tây sấy giòn nguyên quả bọc lớp socola sữa trắng và trà xanh Uji.',
    description:
      'Dâu tây chín mọng được sấy thăng hoa giữ nguyên hương thơm cùng vị chua thanh tự nhiên, sau đó bao phủ dày dặn bởi socola trắng béo ngậy hoặc trà xanh Uji thơm dịu. Cắn vào giòn xốp, chua ngọt vô cùng cuốn.',
    origin: 'Nhật Bản (Hokkaido)',
    shelf_life: '3 tháng',
    storage_note: 'Nơi khô ráo, dưới 23°C',
    badge_text: 'Giới hạn',
    is_featured: true,
    is_active: true,
    sort_order: 4,
    created_at: '2026-11-25',
  },
  {
    product_id: 'prod_05',
    slug: 'banh-quy-caramel-que-va-que-socola',
    name: 'Bánh Quy Caramel Quế & Que Pretzel Socola Đen',
    brand: 'Lotus Biscoff',
    category_id: 'cat_an_vat',
    collection_ids: ['col_europe'],
    short_description: 'Bánh quy caramel thơm nồng hương quế Bỉ cùng que bánh mặn nhúng socola đen.',
    description:
      'Cặp đôi hoàn hảo cho tách cà phê sữa hoặc trà đen buổi sáng. Bánh quy Biscoff nướng vàng giòn với vị đường nâu caramel đặc trưng, kết hợp cùng que bánh pretzel giòn mặn nhúng socola đen 60% ít ngọt.',
    origin: 'Bỉ & Nhật Bản',
    shelf_life: '9 tháng',
    storage_note: 'Đóng kín miệng túi sau khi mở',
    is_featured: false,
    is_active: true,
    sort_order: 5,
    created_at: '2026-11-24',
  },
  {
    product_id: 'prod_06',
    slug: 'hop-qua-le-hoi-emlee-signature',
    name: 'Hộp Quà Mùa Lễ Hội Emlee Signature',
    brand: 'Emlee Curated',
    category_id: 'cat_qua_tang',
    collection_ids: ['col_festive', 'col_bestseller'],
    short_description: 'Hộp quà nhung đỏ burgundy hoặc sọc xanh pastel thắt nơ kèm thiệp viết tay.',
    description:
      'Bộ quà tặng độc quyền do Emlee tuyển chọn và đóng hộp theo phong cách tiệm bánh cổ điển. Bên trong gồm socola truffle cacao, bánh quy bơ nướng thủ công và thiệp chúc mừng in giấy mỹ thuật — sẵn sàng gửi tặng người thương.',
    origin: 'Tuyển chọn Nhật – Pháp – Bỉ',
    shelf_life: '45 ngày',
    storage_note: 'Bảo quản nơi mát dưới 22°C',
    badge_text: 'Quà tặng',
    is_featured: true,
    is_active: true,
    sort_order: 6,
    created_at: '2026-11-29',
  },
  {
    product_id: 'prod_07',
    slug: 'banh-luoi-meo-shiroi-koibito',
    name: 'Bánh Lưỡi Mèo Kẹp Socola Trắng Shiroi Koibito',
    brand: 'Ishiya',
    category_id: 'cat_banh_quy',
    collection_ids: ['col_japan', 'col_festive'],
    short_description: 'Bánh Langue de Chat nướng viền vàng thơm bơ kẹp thanh socola trắng Hokkaido.',
    description:
      'Biểu tượng bánh ngọt xứ tuyết Hokkaido suốt hơn 4 thập kỷ. Lớp vỏ Langue de Chat nướng mỏng giòn tan với viền vàng nhẹ, kẹp giữa là miếng socola trắng nguyên bản pha chế riêng cho dòng bánh này.',
    origin: 'Nhật Bản (Sapporo)',
    shelf_life: '4 tháng',
    storage_note: 'Tránh ánh nắng trực tiếp, dưới 25°C',
    is_featured: false,
    is_active: true,
    sort_order: 7,
    created_at: '2026-11-23',
  },
  {
    product_id: 'prod_08',
    slug: 'socola-tuoi-mua-dong-meltykiss',
    name: 'Socola Tươi Mùa Đông Meltykiss',
    brand: 'Meiji',
    category_id: 'cat_socola',
    collection_ids: ['col_festive', 'col_japan'],
    short_description: 'Phiên bản chỉ bán vào mùa đông Nhật Bản, viên socola vuông tan mềm ở 23°C.',
    description:
      'Dòng socola theo mùa được mong chờ nhất mỗi dịp cuối năm. Từng viên socola gói lẻ tinh tế phủ bột cacao mỏng, mang vị ngọt dịu của kem sữa, dâu tây chín hoặc trà xanh đậm đà.',
    origin: 'Nhật Bản',
    shelf_life: '6 tháng',
    storage_note: 'Nơi thoáng mát dưới 22°C',
    badge_text: 'Theo mùa',
    is_featured: false,
    is_active: true,
    sort_order: 8,
    created_at: '2026-11-22',
  },
  {
    product_id: 'prod_09',
    slug: 'set-banh-que-bo-mat-ong-tra-chieu',
    name: 'Bánh Quế Mỏng Bơ Mật Ong Pháp',
    brand: 'Jules Destrooper',
    category_id: 'cat_an_vat',
    collection_ids: ['col_europe'],
    short_description: 'Bánh waffle bơ mỏng giòn nướng vàng với đường rắc nhẹ, chuẩn vị trà chiều.',
    description:
      'Công thức bánh bơ gia truyền từ nước Bỉ sử dụng 100% bơ nguyên chất, không hương liệu nhân tạo. Bánh mỏng, xốp giòn và dậy mùi bơ nướng dịu ngọt, thích hợp dùng kèm trà hoa cúc hoặc latte nóng.',
    origin: 'Bỉ',
    shelf_life: '8 tháng',
    storage_note: 'Nơi khô ráo, kín gió',
    is_featured: false,
    is_active: true,
    sort_order: 9,
    created_at: '2026-11-21',
  },
  {
    product_id: 'prod_10',
    slug: 'truffle-hanh-nhan-phu-cacao-godiva',
    name: 'Viên Truffle Hạnh Nhân Phủ Cacao Mịn',
    brand: 'Godiva',
    category_id: 'cat_socola',
    collection_ids: ['col_festive', 'col_europe'],
    short_description: 'Socola truffle nhân kem hạt phỉ rắc hạnh nhân rang giòn và bột cacao đắng nhẹ.',
    description:
      'Hộp 12 viên truffle tuyển chọn mang đậm dấu ấn thủ công Bỉ: lớp cacao phủ ngoài đắng dịu cân bằng hoàn hảo với nhân praline bùi béo và vụn hạnh nhân rang thơm giòn.',
    origin: 'Bỉ',
    shelf_life: '7 tháng',
    storage_note: 'Bảo quản mát 15–20°C',
    is_featured: false,
    is_active: true,
    sort_order: 10,
    created_at: '2026-11-20',
  },
];

export const DEMO_VARIANTS: VariantRow[] = [
  // prod_01 — Royce' Nama
  {
    variant_id: 'var_01_a',
    product_id: 'prod_01',
    variant_name: 'Au Lait (Socola Sữa) · 20 viên',
    flavor: 'Au Lait',
    weight_or_pack: '190g / 20 viên',
    price_vnd: 285000,
    sku: 'ROY-NAMA-AULAIT',
    image_id: 'img_01_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_01_b',
    product_id: 'prod_01',
    variant_name: 'Matcha Uji · 20 viên',
    flavor: 'Matcha Uji',
    weight_or_pack: '190g / 20 viên',
    price_vnd: 295000,
    sku: 'ROY-NAMA-MATCHA',
    image_id: 'img_01_a',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_01_c',
    product_id: 'prod_01',
    variant_name: 'Combo 2 Hộp (Au Lait + Matcha)',
    flavor: 'Mix 2 vị',
    weight_or_pack: '2 x 190g',
    price_vnd: 550000,
    compare_at_price_vnd: 580000,
    sku: 'ROY-NAMA-COMBO2',
    image_id: 'img_01_b',
    in_stock: true,
    is_default: false,
    sort_order: 3,
  },

  // prod_02 — Tokyo Milk Cheese
  {
    variant_id: 'var_02_a',
    product_id: 'prod_02',
    variant_name: 'Muối Biển & Camembert · 10 bánh',
    flavor: 'Muối Biển & Camembert',
    weight_or_pack: 'Hộp 10 bánh',
    price_vnd: 310000,
    sku: 'TMC-SALT-10',
    image_id: 'img_02_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_02_b',
    product_id: 'prod_02',
    variant_name: 'Mật Ong & Gorgonzola · 10 bánh',
    flavor: 'Mật Ong & Gorgonzola',
    weight_or_pack: 'Hộp 10 bánh',
    price_vnd: 325000,
    sku: 'TMC-HONEY-10',
    image_id: 'img_02_a',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_02_c',
    product_id: 'prod_02',
    variant_name: 'Hộp Thiếc Xanh Mix 2 Vị · 20 bánh',
    flavor: 'Mix 2 vị',
    weight_or_pack: 'Hộp thiếc 20 bánh',
    price_vnd: 590000,
    compare_at_price_vnd: 635000,
    sku: 'TMC-TIN-20',
    image_id: 'img_02_b',
    in_stock: true,
    is_default: false,
    sort_order: 3,
  },

  // prod_03 — Lindt Lindor
  {
    variant_id: 'var_03_a',
    product_id: 'prod_03',
    variant_name: 'Socola Sữa Truyền Thống · 200g',
    flavor: 'Socola Sữa',
    weight_or_pack: 'Hộp 200g (~16 viên)',
    price_vnd: 215000,
    sku: 'LND-MILK-200',
    image_id: 'img_03_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_03_b',
    product_id: 'prod_03',
    variant_name: 'Socola Đen 70% Cacao · 200g',
    flavor: 'Đen 70%',
    weight_or_pack: 'Hộp 200g (~16 viên)',
    price_vnd: 225000,
    sku: 'LND-DARK-200',
    image_id: 'img_03_a',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_03_c',
    product_id: 'prod_03',
    variant_name: 'Hạt Phỉ Praline · 200g',
    flavor: 'Hạt Phỉ',
    weight_or_pack: 'Hộp 200g (~16 viên)',
    price_vnd: 230000,
    sku: 'LND-HAZEL-200',
    image_id: 'img_03_a',
    in_stock: true,
    is_default: false,
    sort_order: 3,
  },
  {
    variant_id: 'var_03_d',
    product_id: 'prod_03',
    variant_name: 'Hộp Mix 4 Vị Lễ Hội · 400g',
    flavor: 'Mix 4 vị',
    weight_or_pack: 'Hộp 400g (~32 viên)',
    price_vnd: 410000,
    compare_at_price_vnd: 445000,
    sku: 'LND-MIX-400',
    image_id: 'img_03_b',
    in_stock: true,
    is_default: false,
    sort_order: 4,
  },

  // prod_04 — Rokkatei Strawberry
  {
    variant_id: 'var_04_a',
    product_id: 'prod_04',
    variant_name: 'Phủ Socola Trắng · Hũ 130g',
    flavor: 'Socola Trắng',
    weight_or_pack: '130g',
    price_vnd: 265000,
    sku: 'ROK-STR-WHITE',
    image_id: 'img_04_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_04_b',
    product_id: 'prod_04',
    variant_name: 'Phủ Matcha Uji · Hũ 130g',
    flavor: 'Matcha Uji',
    weight_or_pack: '130g',
    price_vnd: 275000,
    sku: 'ROK-STR-MATCHA',
    image_id: 'img_04_a',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_04_c',
    product_id: 'prod_04',
    variant_name: 'Combo 2 Hũ (Trắng + Matcha)',
    flavor: 'Mix 2 vị',
    weight_or_pack: '2 x 130g',
    price_vnd: 515000,
    compare_at_price_vnd: 540000,
    sku: 'ROK-STR-COMBO2',
    image_id: 'img_04_b',
    in_stock: true,
    is_default: false,
    sort_order: 3,
  },

  // prod_05 — Lotus & Pretzel
  {
    variant_id: 'var_05_a',
    product_id: 'prod_05',
    variant_name: 'Bánh Quy Caramel Quế · 250g',
    flavor: 'Caramel Quế',
    weight_or_pack: '250g (32 bánh)',
    price_vnd: 125000,
    sku: 'LOT-CAR-250',
    image_id: 'img_05_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_05_b',
    product_id: 'prod_05',
    variant_name: 'Que Pretzel Socola Đen · Hộp 120g',
    flavor: 'Socola Đen 60%',
    weight_or_pack: '120g',
    price_vnd: 145000,
    sku: 'LOT-PRZ-120',
    image_id: 'img_05_a',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_05_c',
    product_id: 'prod_05',
    variant_name: 'Combo Trà Chiều 3 Món',
    flavor: 'Caramel + Pretzel + Waffle',
    weight_or_pack: 'Set 3 gói',
    price_vnd: 355000,
    compare_at_price_vnd: 385000,
    sku: 'LOT-TEA-SET3',
    image_id: 'img_05_b',
    in_stock: true,
    is_default: false,
    sort_order: 3,
  },

  // prod_06 — Emlee Signature Gift Box
  {
    variant_id: 'var_06_a',
    product_id: 'prod_06',
    variant_name: 'Hộp Nhung Đỏ Burgundy · Truffle & Bánh Bơ',
    flavor: 'Truffle + Bánh Bơ Pháp',
    weight_or_pack: 'Hộp quà size M + Thiệp',
    price_vnd: 680000,
    sku: 'EML-GIFT-BURG',
    image_id: 'img_06_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_06_b',
    product_id: 'prod_06',
    variant_name: 'Hộp Sọc Xanh Pastel · Tuyển Chọn Nhật - Pháp',
    flavor: 'Nama + Bánh Phô Mai + Dâu Sấy',
    weight_or_pack: 'Hộp quà size L + Thiệp',
    price_vnd: 890000,
    sku: 'EML-GIFT-BLUE',
    image_id: 'img_06_b',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },

  // prod_07 — Shiroi Koibito
  {
    variant_id: 'var_07_a',
    product_id: 'prod_07',
    variant_name: 'Socola Trắng · Hộp 12 bánh',
    flavor: 'Socola Trắng',
    weight_or_pack: 'Hộp 12 bánh',
    price_vnd: 275000,
    sku: 'ISH-SHR-12W',
    image_id: 'img_07_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_07_b',
    product_id: 'prod_07',
    variant_name: 'Mix Trắng & Socola Sữa · Hộp 18 bánh',
    flavor: 'Mix 2 vị',
    weight_or_pack: 'Hộp 18 bánh',
    price_vnd: 395000,
    sku: 'ISH-SHR-18M',
    image_id: 'img_07_b',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },

  // prod_08 — Meiji Meltykiss
  {
    variant_id: 'var_08_a',
    product_id: 'prod_08',
    variant_name: 'Cacao Kem Sữa · Hộp 56g',
    flavor: 'Cacao Sữa',
    weight_or_pack: '56g',
    price_vnd: 95000,
    sku: 'MEI-MK-MILK',
    image_id: 'img_08_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
  {
    variant_id: 'var_08_b',
    product_id: 'prod_08',
    variant_name: 'Dâu Tây Kem · Hộp 53g',
    flavor: 'Dâu Tây',
    weight_or_pack: '53g',
    price_vnd: 98000,
    sku: 'MEI-MK-STR',
    image_id: 'img_08_b',
    in_stock: true,
    is_default: false,
    sort_order: 2,
  },
  {
    variant_id: 'var_08_c',
    product_id: 'prod_08',
    variant_name: 'Trà Xanh Đậm · Hộp 53g',
    flavor: 'Matcha',
    weight_or_pack: '53g',
    price_vnd: 98000,
    sku: 'MEI-MK-MAT',
    image_id: 'img_08_a',
    in_stock: false,
    is_default: false,
    sort_order: 3,
  },

  // prod_09 — Single-variant quick-add item
  {
    variant_id: 'var_09_a',
    product_id: 'prod_09',
    variant_name: 'Hộp Tiêu Chuẩn · 175g',
    flavor: 'Bơ Nguyên Chất',
    weight_or_pack: '175g',
    price_vnd: 165000,
    sku: 'JUL-WAF-175',
    image_id: 'img_09_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },

  // prod_10 — Single-variant quick-add item
  {
    variant_id: 'var_10_a',
    product_id: 'prod_10',
    variant_name: 'Hộp 12 Viên Tuyển Chọn · 140g',
    flavor: 'Hạnh Nhân & Cacao',
    weight_or_pack: '140g / 12 viên',
    price_vnd: 345000,
    sku: 'GDV-TRF-140',
    image_id: 'img_10_a',
    in_stock: true,
    is_default: true,
    sort_order: 1,
  },
];

export const DEMO_IMAGES: ImageRow[] = [
  // prod_01
  {
    image_id: 'img_01_a',
    product_id: 'prod_01',
    url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
    alt_text: 'Hộp Nama Chocolate vị Cacao và Matcha Uji kèm nĩa gỗ',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_01_b',
    product_id: 'prod_01',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    alt_text: 'Bày trí hộp quà socola và bánh ngọt Emlee Order',
    is_primary: false,
    sort_order: 2,
  },
  // prod_02
  {
    image_id: 'img_02_a',
    product_id: 'prod_02',
    url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
    alt_text: 'Bánh quy phô mai sữa và bánh quy bơ cùng hộp thiếc xanh pastel',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_02_b',
    product_id: 'prod_02',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    alt_text: 'Set bánh quy bơ và hộp quà lễ hội trên mặt bàn đá kem',
    is_primary: false,
    sort_order: 2,
  },
  // prod_03
  {
    image_id: 'img_03_a',
    product_id: 'prod_03',
    url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
    alt_text: 'Viên socola truffle cacao, hạt phỉ và giấy gói đỏ burgundy trên đĩa gốm trắng',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_03_b',
    product_id: 'prod_03',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    alt_text: 'Socola truffle kết hợp hộp quà nhung đỏ burgundy Emlee',
    is_primary: false,
    sort_order: 2,
  },
  // prod_04
  {
    image_id: 'img_04_a',
    product_id: 'prod_04',
    url: '/src/assets/images/prod_strawberry_sweets_1796058187740.jpg',
    alt_text: 'Dâu tây sấy lạnh nguyên quả bọc socola trắng và matcha cắt đôi',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_04_b',
    product_id: 'prod_04',
    url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
    alt_text: 'Bộ đôi socola matcha nội địa Nhật Bản',
    is_primary: false,
    sort_order: 2,
  },
  // prod_05
  {
    image_id: 'img_05_a',
    product_id: 'prod_05',
    url: '/src/assets/images/prod_caramel_biscuits_1796058199189.jpg',
    alt_text: 'Bánh quy caramel quế Bỉ, bánh waffle bơ và que bánh nhúng socola đen',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_05_b',
    product_id: 'prod_05',
    url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
    alt_text: 'Bánh quy trà chiều xếp lớp bên hộp thiếc xanh',
    is_primary: false,
    sort_order: 2,
  },
  // prod_06
  {
    image_id: 'img_06_a',
    product_id: 'prod_06',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    alt_text: 'Hộp quà nhung đỏ burgundy và hộp sọc xanh pastel Emlee Signature',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_06_b',
    product_id: 'prod_06',
    url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
    alt_text: 'Chi tiết socola truffle bên trong hộp quà Emlee Signature',
    is_primary: false,
    sort_order: 2,
  },
  {
    image_id: 'img_06_c',
    product_id: 'prod_06',
    url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
    alt_text: 'Bánh quy bơ tuyển chọn đi kèm hộp quà',
    is_primary: false,
    sort_order: 3,
  },
  // prod_07
  {
    image_id: 'img_07_a',
    product_id: 'prod_07',
    url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
    alt_text: 'Bánh lưỡi mèo kẹp socola trắng Shiroi Koibito',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_07_b',
    product_id: 'prod_07',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
    alt_text: 'Bánh quy bơ trắng trang trí bàn trà',
    is_primary: false,
    sort_order: 2,
  },
  // prod_08
  {
    image_id: 'img_08_a',
    product_id: 'prod_08',
    url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
    alt_text: 'Socola tươi mùa đông Meltykiss phủ bột cacao và matcha',
    is_primary: true,
    sort_order: 1,
  },
  {
    image_id: 'img_08_b',
    product_id: 'prod_08',
    url: '/src/assets/images/prod_strawberry_sweets_1796058187740.jpg',
    alt_text: 'Hương vị dâu tây kem mùa đông Nhật Bản',
    is_primary: false,
    sort_order: 2,
  },
  // prod_09
  {
    image_id: 'img_09_a',
    product_id: 'prod_09',
    url: '/src/assets/images/prod_caramel_biscuits_1796058199189.jpg',
    alt_text: 'Bánh quế mỏng bơ mật ong Bỉ trên khay đá kem',
    is_primary: true,
    sort_order: 1,
  },
  // prod_10
  {
    image_id: 'img_10_a',
    product_id: 'prod_10',
    url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
    alt_text: 'Viên truffle hạnh nhân phủ cacao mịn trên đĩa sứ',
    is_primary: true,
    sort_order: 1,
  },
];

export function parseSettingsRows(rows: SettingRow[]): SiteSettings {
  const map = new Map<string, string>();
  for (const row of rows) {
    map.set(row.key, row.value);
  }
  const get = (key: string, fallback = '') => map.get(key) ?? fallback;

  return {
    brand_name: get('brand_name', 'Emlee Order'),
    brand_tagline: get('brand_tagline'),
    campaign_kicker: get('campaign_kicker'),
    hero_title: get('hero_title'),
    hero_subtitle: get('hero_subtitle'),
    hero_cta_label: get('hero_cta_label', 'Khám phá catalog'),
    hero_image_url: get('hero_image_url'),
    order_batch_note: get('order_batch_note'),
    contact_facebook: get('contact_facebook', 'facebook.com/thly1104'),
    contact_facebook_url: get('contact_facebook_url', 'https://www.facebook.com/thly1104/'),
    contact_group: get('contact_group', 'Group Gom Order Emlee'),
    contact_group_url: get(
      'contact_group_url',
      'https://www.facebook.com/groups/1946030809601083'
    ),
    contact_zalo: get('contact_zalo', '0924627264'),
    contact_phone: get('contact_phone', '0924627264'),
    order_guide_step_1: get('order_guide_step_1'),
    order_guide_step_2: get('order_guide_step_2'),
    order_guide_step_3: get('order_guide_step_3'),
    order_guide_step_4: get('order_guide_step_4'),
  };
}

/**
 * Pure relational join hydrating raw 6-tab Google Sheets data into storefront CatalogPayload.
 * Used identically for Demo data (Phase 1) and live Google Sheets data (Phase 2).
 */
export const EMLEE_PRESET_IMAGES: Array<{ label: string; url: string }> = [
  {
    label: 'Hộp quà Emlee Signature',
    url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
  },
  {
    label: 'Nama Chocolate Hokkaido',
    url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
  },
  {
    label: 'Bánh quy phô mai & bơ',
    url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
  },
  {
    label: 'Socola Truffle Bỉ',
    url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
  },
  {
    label: 'Dâu sấy phủ kem Matcha',
    url: '/src/assets/images/prod_strawberry_sweets_1796058187740.jpg',
  },
  {
    label: 'Bánh quy Caramel & Trà chiều',
    url: '/src/assets/images/prod_caramel_biscuits_1796058199189.jpg',
  },
];

export function hydrateCatalog(
  tables: RawSheetTables,
  meta: {
    source: 'demo' | 'google_sheets' | 'firestore';
    isDemoData: boolean;
    spreadsheetId: string;
    demoNotice?: string;
  }
): CatalogPayload {
  const activeCategories = tables.CATEGORIES.filter((c) => c.is_active).sort(
    (a, b) => a.sort_order - b.sort_order
  );
  const activeCollections = tables.COLLECTIONS.filter((c) => c.is_active).sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const categoryById = new Map(activeCategories.map((c) => [c.category_id, c]));
  const collectionById = new Map(activeCollections.map((c) => [c.collection_id, c]));

  const products: CatalogProduct[] = tables.PRODUCTS.filter((p) => p.is_active)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((product) => {
      const variants = tables.VARIANTS.filter((v) => v.product_id === product.product_id).sort(
        (a, b) => a.sort_order - b.sort_order
      );
      const images = tables.IMAGES.filter((img) => img.product_id === product.product_id).sort(
        (a, b) => {
          if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
          return a.sort_order - b.sort_order;
        }
      );

      const defaultVariant =
        variants.find((v) => v.is_default && v.in_stock) ||
        variants.find((v) => v.in_stock) ||
        variants[0];

      const prices = variants.map((v) => v.price_vnd);
      const minPriceVnd = prices.length ? Math.min(...prices) : 0;
      const maxPriceVnd = prices.length ? Math.max(...prices) : 0;
      const hasStock = variants.some((v) => v.in_stock);

      const collections = product.collection_ids
        .map((id) => collectionById.get(id))
        .filter((c): c is CollectionRow => Boolean(c));

      return {
        ...product,
        category: categoryById.get(product.category_id),
        collections,
        variants,
        images,
        minPriceVnd,
        maxPriceVnd,
        defaultVariant,
        hasStock,
      };
    })
    .filter((p) => p.variants.length > 0);

  return {
    meta: {
      source: meta.source,
      isDemoData: meta.isDemoData,
      spreadsheetId: meta.spreadsheetId,
      demoNotice:
        meta.demoNotice ??
        'Đang hiển thị dữ liệu mẫu để kiểm tra giao diện. Catalog chính thức sẽ đồng bộ từ Google Sheets.',
      updatedAt: new Date().toISOString(),
    },
    settings: parseSettingsRows(tables.SETTINGS),
    categories: activeCategories,
    collections: activeCollections,
    products,
  };
}

export function getDemoCatalogPayload(): CatalogPayload {
  return hydrateCatalog(
    {
      PRODUCTS: DEMO_PRODUCTS,
      VARIANTS: DEMO_VARIANTS,
      IMAGES: DEMO_IMAGES,
      CATEGORIES: DEMO_CATEGORIES,
      COLLECTIONS: DEMO_COLLECTIONS,
      SETTINGS: DEMO_SETTINGS,
    },
    {
      source: 'demo',
      isDemoData: IS_DEMO_CATALOG,
      spreadsheetId: EMLEE_SPREADSHEET_ID,
    }
  );
}
