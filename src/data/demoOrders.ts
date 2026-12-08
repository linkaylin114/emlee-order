import type { OrderItemRow, OrderRecord, OrderRow, RawOrderSheetTables } from '../types/order';

/**
 * Helper to create ISO dates relative to the current date so
 * Admin "Đơn mới hôm nay" and time filters always work meaningfully in Demo mode.
 */
function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

function daysAgo(days: number, hourOffset = 2): string {
  return new Date(Date.now() - (days * 24 + hourOffset) * 60 * 60 * 1000).toISOString();
}

/**
 * Clearly marked DEMO orders matching ORDERS + ORDER_ITEMS Google Sheets structure.
 * Used for Phase 1 UI/UX simulation before connecting live Google Sheets 2-way sync.
 */
export const DEMO_ORDERS: OrderRecord[] = [
  {
    order_id: 'EML-2701-106',
    created_at: hoursAgo(1),
    updated_at: hoursAgo(1),
    customer_name: 'Nguyễn Minh Anh',
    customer_phone: '0938112456',
    customer_social: 'fb.com/minhanh.ng',
    shipping_address: '124 Nguyễn Đình Chiểu, Quận 3, TP.HCM',
    customer_note: 'Gói kỹ giúp mình để mang đi biếu Tết nha Emlee.',
    admin_note: 'Khách nhắn Facebook xác nhận lấy hộp đỏ.',
    subtotal_vnd: 965000,
    shipping_fee_vnd: 0,
    total_vnd: 965000,
    total_quantity: 2,
    order_status: 'pending',
    payment_status: 'unpaid',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-106-1',
        order_id: 'EML-2701-106',
        product_id: 'prod_06',
        variant_id: 'var_06_a',
        product_name: 'Hộp Quà Mùa Lễ Hội Emlee Signature',
        brand: 'Emlee Curated',
        variant_name: 'Hộp Nhung Đỏ Burgundy · Truffle & Bánh Bơ',
        image_url: '/src/assets/images/hero_emlee_confectionery_1796058187499.jpg',
        unit_price_vnd: 680000,
        quantity: 1,
        line_total_vnd: 680000,
      },
      {
        order_item_id: 'ITEM-106-2',
        order_id: 'EML-2701-106',
        product_id: 'prod_01',
        variant_id: 'var_01_a',
        product_name: 'Nama Chocolate Tuyển Chọn Hokkaido',
        brand: "Royce'",
        variant_name: 'Au Lait (Socola Sữa) · 20 viên',
        image_url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
        unit_price_vnd: 285000,
        quantity: 1,
        line_total_vnd: 285000,
      },
    ],
  },
  {
    order_id: 'EML-2701-105',
    created_at: hoursAgo(4),
    updated_at: hoursAgo(3),
    customer_name: 'Trần Thảo Vy',
    customer_phone: '0912778890',
    customer_social: 'Zalo: Thảo Vy',
    shipping_address: '45 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
    customer_note: 'Giao giờ hành chính giúp mình.',
    admin_note: 'Đã nhận cọc 200k qua chuyển khoản.',
    subtotal_vnd: 585000,
    shipping_fee_vnd: 30000,
    total_vnd: 615000,
    total_quantity: 2,
    order_status: 'confirmed',
    payment_status: 'deposited',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-105-1',
        order_id: 'EML-2701-105',
        product_id: 'prod_02',
        variant_id: 'var_02_a',
        product_name: 'Bánh Quy Phô Mai Sữa & Bơ Pháp',
        brand: 'Tokyo Milk Cheese',
        variant_name: 'Muối Biển & Camembert · 10 bánh',
        image_url: '/src/assets/images/prod_butter_cookies_1796058185494.jpg',
        unit_price_vnd: 310000,
        quantity: 1,
        line_total_vnd: 310000,
      },
      {
        order_item_id: 'ITEM-105-2',
        order_id: 'EML-2701-105',
        product_id: 'prod_04',
        variant_id: 'var_04_b',
        product_name: 'Dâu Tây Sấy Lạnh Phủ Socola Trắng & Matcha',
        brand: 'Rokkatei',
        variant_name: 'Phủ Matcha Uji · Hũ 130g',
        image_url: '/src/assets/images/prod_strawberry_sweets_1796058187740.jpg',
        unit_price_vnd: 275000,
        quantity: 1,
        line_total_vnd: 275000,
      },
    ],
  },
  {
    order_id: 'EML-2701-104',
    created_at: daysAgo(1),
    updated_at: hoursAgo(12),
    customer_name: 'Lê Hoàng Phúc',
    customer_phone: '0977334512',
    customer_social: 'fb.com/hoangphuc.le',
    shipping_address: '88 Phan Xích Long, Phú Nhuận, TP.HCM',
    customer_note: '',
    admin_note: 'Đã gom đủ hàng lô tuần này, đang đóng gói.',
    subtotal_vnd: 820000,
    shipping_fee_vnd: 25000,
    total_vnd: 845000,
    total_quantity: 2,
    order_status: 'processing',
    payment_status: 'deposited',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-104-1',
        order_id: 'EML-2701-104',
        product_id: 'prod_03',
        variant_id: 'var_03_d',
        product_name: 'Socola Truffle Nhân Kem Mịn Bỉ & Thụy Sĩ',
        brand: 'Lindt Lindor',
        variant_name: 'Hộp Mix 4 Vị Lễ Hội · 400g',
        image_url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
        unit_price_vnd: 410000,
        quantity: 2,
        line_total_vnd: 820000,
      },
    ],
  },
  {
    order_id: 'EML-2701-103',
    created_at: daysAgo(3),
    updated_at: daysAgo(1),
    customer_name: 'Phạm Quỳnh Chi',
    customer_phone: '0909887231',
    customer_social: 'Zalo: Quỳnh Chi',
    shipping_address: '210 Trần Phú, Hải Châu, Đà Nẵng',
    customer_note: 'Nhắn trước 30 phút khi giao nha.',
    admin_note: 'Đã gửi GHTK mã vận đơn demo.',
    subtotal_vnd: 515000,
    shipping_fee_vnd: 35000,
    total_vnd: 550000,
    total_quantity: 1,
    order_status: 'shipping',
    payment_status: 'paid',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-103-1',
        order_id: 'EML-2701-103',
        product_id: 'prod_04',
        variant_id: 'var_04_c',
        product_name: 'Dâu Tây Sấy Lạnh Phủ Socola Trắng & Matcha',
        brand: 'Rokkatei',
        variant_name: 'Combo 2 Hũ (Trắng + Matcha)',
        image_url: '/src/assets/images/prod_strawberry_sweets_1796058187740.jpg',
        unit_price_vnd: 515000,
        quantity: 1,
        line_total_vnd: 515000,
      },
    ],
  },
  {
    order_id: 'EML-2701-102',
    created_at: daysAgo(6),
    updated_at: daysAgo(2),
    customer_name: 'Đặng Gia Hân',
    customer_phone: '0984556123',
    customer_social: 'fb.com/giahan.dang',
    shipping_address: '19 Võ Văn Tần, Quận 3, TP.HCM',
    customer_note: 'Lấy thêm 1 túi giấy giúp mình.',
    admin_note: 'Khách đã nhận hàng và phản hồi khen ngon.',
    subtotal_vnd: 700000,
    shipping_fee_vnd: 20000,
    total_vnd: 720000,
    total_quantity: 2,
    order_status: 'completed',
    payment_status: 'paid',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-102-1',
        order_id: 'EML-2701-102',
        product_id: 'prod_05',
        variant_id: 'var_05_c',
        product_name: 'Bánh Quy Caramel Quế & Que Pretzel Socola Đen',
        brand: 'Lotus Biscoff',
        variant_name: 'Combo Trà Chiều 3 Món',
        image_url: '/src/assets/images/prod_caramel_biscuits_1796058199189.jpg',
        unit_price_vnd: 355000,
        quantity: 1,
        line_total_vnd: 355000,
      },
      {
        order_item_id: 'ITEM-102-2',
        order_id: 'EML-2701-102',
        product_id: 'prod_10',
        variant_id: 'var_10_a',
        product_name: 'Viên Truffle Hạnh Nhân Phủ Cacao Mịn',
        brand: 'Godiva',
        variant_name: 'Hộp 12 Viên Tuyển Chọn · 140g',
        image_url: '/src/assets/images/prod_belgian_truffles_1796058187678.jpg',
        unit_price_vnd: 345000,
        quantity: 1,
        line_total_vnd: 345000,
      },
    ],
  },
  {
    order_id: 'EML-2701-101',
    created_at: daysAgo(9),
    updated_at: daysAgo(8),
    customer_name: 'Võ Quốc Bảo',
    customer_phone: '0903441188',
    customer_social: '',
    shipping_address: '',
    customer_note: 'Đặt nhầm vị, nhờ shop hủy giúp.',
    admin_note: 'Khách đổi sang đơn mới, đã hoàn cọc.',
    subtotal_vnd: 190000,
    shipping_fee_vnd: 0,
    total_vnd: 190000,
    total_quantity: 2,
    order_status: 'cancelled',
    payment_status: 'refunded',
    is_demo: true,
    sync_status: 'local_demo',
    items: [
      {
        order_item_id: 'ITEM-101-1',
        order_id: 'EML-2701-101',
        product_id: 'prod_08',
        variant_id: 'var_08_a',
        product_name: 'Socola Tươi Mùa Đông Meltykiss',
        brand: 'Meiji',
        variant_name: 'Cacao Kem Sữa · Hộp 56g',
        image_url: '/src/assets/images/prod_nama_chocolate_1796058185373.jpg',
        unit_price_vnd: 95000,
        quantity: 2,
        line_total_vnd: 190000,
      },
    ],
  },
];

/**
 * Splits hydrated OrderRecord[] into flat ORDERS + ORDER_ITEMS sheet tables
 * for future 2-way Google Sheets export / sync.
 */
export function serializeOrdersToSheetTables(orders: OrderRecord[]): RawOrderSheetTables {
  const ORDERS: OrderRow[] = [];
  const ORDER_ITEMS: OrderItemRow[] = [];

  for (const order of orders) {
    const { items, ...orderRow } = order;
    ORDERS.push(orderRow);
    ORDER_ITEMS.push(...items);
  }

  return { ORDERS, ORDER_ITEMS };
}

/**
 * Hydrates raw ORDERS + ORDER_ITEMS Google Sheets rows back into OrderRecord[]
 * for future 2-way Google Sheets import / sync.
 */
export function hydrateOrdersFromSheetTables(tables: RawOrderSheetTables): OrderRecord[] {
  const itemsByOrderId = new Map<string, OrderItemRow[]>();
  for (const item of tables.ORDER_ITEMS) {
    const list = itemsByOrderId.get(item.order_id) || [];
    list.push(item);
    itemsByOrderId.set(item.order_id, list);
  }

  return tables.ORDERS.map((row) => ({
    ...row,
    items: itemsByOrderId.get(row.order_id) || [],
  })).sort((a, b) => b.created_at.localeCompare(a.created_at));
}
