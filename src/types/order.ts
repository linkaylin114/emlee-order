/**
 * Emlee Order — Order Management Schema
 * Prepared for 2-way Google Sheets synchronization with two dedicated tabs:
 * - ORDERS
 * - ORDER_ITEMS
 */

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipping'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'unpaid' | 'deposited' | 'paid' | 'refunded';

export type OrderSyncStatus = 'local' | 'local_demo' | 'pending_sync' | 'synced';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang xử lý',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Chưa thanh toán',
  deposited: 'Đã cọc',
  paid: 'Đã thanh toán',
  refunded: 'Đã hoàn tiền',
};

export const ORDER_STATUS_LIST: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipping',
  'completed',
  'cancelled',
];

export const PAYMENT_STATUS_LIST: PaymentStatus[] = [
  'unpaid',
  'deposited',
  'paid',
  'refunded',
];

/**
 * Matches the ORDERS sheet tab columns 1-to-1
 */
export interface OrderRow {
  order_id: string;
  created_at: string;
  updated_at: string;
  customer_name: string;
  customer_phone: string;
  customer_social: string;
  shipping_address: string;
  customer_note: string;
  admin_note: string;
  subtotal_vnd: number;
  shipping_fee_vnd: number;
  total_vnd: number;
  total_quantity: number;
  order_status: OrderStatus;
  payment_status: PaymentStatus;
  is_demo: boolean;
  sync_status: OrderSyncStatus;
}

/**
 * Matches the ORDER_ITEMS sheet tab columns 1-to-1
 */
export interface OrderItemRow {
  order_item_id: string;
  order_id: string;
  product_id: string;
  variant_id: string;
  product_name: string;
  brand: string;
  variant_name: string;
  image_url: string;
  unit_price_vnd: number;
  quantity: number;
  line_total_vnd: number;
}

/**
 * Hydrated order record used throughout Storefront Success Modal & Admin Dashboard
 */
export interface OrderRecord extends OrderRow {
  items: OrderItemRow[];
}

export interface CustomerCheckoutInfo {
  customerName: string;
  customerPhone: string;
  customerSocial: string;
  shippingAddress: string;
  customerNote: string;
}

export interface RawOrderSheetTables {
  ORDERS: OrderRow[];
  ORDER_ITEMS: OrderItemRow[];
}
