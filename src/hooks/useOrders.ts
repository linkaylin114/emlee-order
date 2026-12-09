import { useCallback, useEffect, useState } from 'react';
import type { CartItem } from '../types/catalog';
import type {
  CustomerCheckoutInfo,
  OrderItemRow,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
} from '../types/order';


const ORDERS_STORAGE_KEY = 'emlee_order_demo_orders_v1';
const SEED_ORDER_IDS = new Set([
  'EML-2701-101', 'EML-2701-102', 'EML-2701-103', 'EML-2701-104', 'EML-2701-105', 'EML-2701-106',
]);

function isCustomerOrder(value: unknown): value is OrderRecord {
  return isValidOrderRecord(value) && !SEED_ORDER_IDS.has(value.order_id);
}

function generateOrderCode(existingIds: Set<string>): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const rand = String(Math.floor(100 + Math.random() * 900));
    const candidate = `EML-${yy}${mm}${dd}-${rand}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return `EML-${yy}${mm}${dd}-${String(Date.now()).slice(-4)}`;
}

function isValidOrderRecord(value: unknown): value is OrderRecord {
  if (!value || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.order_id === 'string' &&
    typeof o.created_at === 'string' &&
    typeof o.customer_name === 'string' &&
    typeof o.customer_phone === 'string' &&
    typeof o.subtotal_vnd === 'number' &&
    Number.isFinite(o.subtotal_vnd) &&
    typeof o.total_vnd === 'number' &&
    Number.isFinite(o.total_vnd) &&
    Array.isArray(o.items)
  );
}

function restoreCustomerOrders(values: unknown[]): OrderRecord[] {
  return values.filter(isCustomerOrder).map((order) => order.sync_status === 'local_demo'
    ? { ...order, is_demo: false, sync_status: 'local' }
    : order);
}

function loadStoredOrders(): OrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? restoreCustomerOrders(parsed) : [];
  } catch {
    return [];
  }
}

export interface OrderUpdatePatch {
  order_status?: OrderStatus;
  payment_status?: PaymentStatus;
  shipping_fee_vnd?: number;
  admin_note?: string;
}

export function useOrders() {
  const [orders, setOrders] = useState<OrderRecord[]>(loadStoredOrders);

  // Persist changes to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  // Keep synced across browser tabs if Admin & Storefront are open side-by-side
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === ORDERS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setOrders(restoreCustomerOrders(parsed));
          }
        } catch {
          // Ignore malformed event
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const createOrder = useCallback(
    (cartItems: CartItem[], customer: CustomerCheckoutInfo): OrderRecord => {
      const nowIso = new Date().toISOString();
      const existingIds = new Set(orders.map((o) => o.order_id));
      const orderId = generateOrderCode(existingIds);

      const orderItems: OrderItemRow[] = cartItems.map((item, idx) => ({
        order_item_id: `${orderId}-I${idx + 1}`,
        order_id: orderId,
        product_id: item.productId,
        variant_id: item.variantId,
        product_name: item.productName,
        brand: item.brand,
        variant_name: item.variantName,
        image_url: item.imageUrl,
        unit_price_vnd: item.priceVnd,
        quantity: item.quantity,
        line_total_vnd: item.priceVnd * item.quantity,
      }));

      const subtotalVnd = orderItems.reduce((sum, i) => sum + i.line_total_vnd, 0);
      const totalQuantity = orderItems.reduce((sum, i) => sum + i.quantity, 0);

      const newOrder: OrderRecord = {
        order_id: orderId,
        created_at: nowIso,
        updated_at: nowIso,
        customer_name: customer.customerName.trim(),
        customer_phone: customer.customerPhone.trim(),
        customer_social: customer.customerSocial.trim(),
        shipping_address: customer.shippingAddress.trim(),
        customer_note: customer.customerNote.trim(),
        admin_note: '',
        subtotal_vnd: subtotalVnd,
        shipping_fee_vnd: 0,
        total_vnd: subtotalVnd,
        total_quantity: totalQuantity,
        order_status: 'pending',
        payment_status: 'unpaid',
        is_demo: false,
        sync_status: 'local',
        items: orderItems,
      };

      setOrders((prev) => [newOrder, ...prev]);
      return newOrder;
    },
    [orders]
  );

  const updateOrder = useCallback((orderId: string, patch: OrderUpdatePatch) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.order_id !== orderId) return order;
        const nextShipping =
          typeof patch.shipping_fee_vnd === 'number' && !Number.isNaN(patch.shipping_fee_vnd)
            ? Math.max(0, Math.round(patch.shipping_fee_vnd))
            : order.shipping_fee_vnd;
        return {
          ...order,
          order_status: patch.order_status ?? order.order_status,
          payment_status: patch.payment_status ?? order.payment_status,
          shipping_fee_vnd: nextShipping,
          total_vnd: order.subtotal_vnd + nextShipping,
          admin_note: patch.admin_note !== undefined ? patch.admin_note : order.admin_note,
          updated_at: new Date().toISOString(),
        };
      })
    );
  }, []);

  return {
    orders,
    createOrder,
    updateOrder,
  };
}
