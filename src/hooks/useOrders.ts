import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { CartItem, CartPriceUpdate } from '../types/catalog';
import type { CustomerCheckoutInfo, OrderRecord, OrderStatus, PaymentStatus } from '../types/order';

export interface OrderUpdatePatch {
  order_status?: OrderStatus;
  payment_status?: PaymentStatus;
  shipping_fee_vnd?: number;
  admin_note?: string;
}

export class CartPriceChangedError extends Error {
  constructor(message: string, readonly updates: CartPriceUpdate[]) {
    super(message);
  }
}

export async function submitOrder(items: CartItem[], customer: CustomerCheckoutInfo, requestId: string) {
  const response = await fetch('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId, customer,
      items: items.map(({ productId, variantId, quantity, priceVnd }) => ({ productId, variantId, quantity, priceVnd })),
    }),
  });
  const data = await response.json() as { error?: string; order?: OrderRecord; priceUpdates?: CartPriceUpdate[] };
  if (response.status === 409 && data.priceUpdates?.length) {
    throw new CartPriceChangedError(data.error ?? 'Giỏ hàng đã cập nhật giá mới.', data.priceUpdates);
  }
  if (!response.ok || !data.order) throw new Error(data.error ?? 'Chưa gửi được đơn. Vui lòng thử lại.');
  return data.order;
}

export function useOrders(admin: User) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [trash, setTrash] = useState<{ order: OrderRecord; expiresAt: string }[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const sequence = ++latest.current;
    try {
      const response = await fetch('/api/admin/orders', { headers: { Authorization: `Bearer ${await admin.getIdToken()}` } });
      const data = await response.json() as { orders?: OrderRecord[]; trash?: typeof trash; error?: string };
      if (!response.ok || !data.orders) throw new Error(data.error ?? 'Không tải được danh sách đơn.');
      if (latest.current === sequence) {
        setOrders(data.orders);
        setTrash(data.trash ?? []);
        setError('');
      }
    } catch (error) {
      if (latest.current === sequence) setError(error instanceof Error ? error.message : 'Không tải được danh sách đơn.');
    } finally {
      if (latest.current === sequence) setLoading(false);
    }
  }, [admin]);

  useEffect(() => {
    void reload();
    const timer = window.setInterval(reload, 30000);
    window.addEventListener('focus', reload);
    return () => {
      latest.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', reload);
    };
  }, [reload]);

  const updateOrder = useCallback(async (orderId: string, patch: OrderUpdatePatch) => {
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
        body: JSON.stringify({ orderId, patch }),
      });
      const data = await response.json() as { order?: OrderRecord; error?: string };
      if (!response.ok || !data.order) throw new Error(data.error ?? 'Không lưu được cập nhật đơn.');
      await reload();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không lưu được cập nhật đơn.');
    }
  }, [admin, reload]);

  async function moveOrder(orderId: string, action: 'trash' | 'restore') {
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
        body: JSON.stringify({ orderId, action }),
      });
      const data = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !data.ok) throw new Error(data.error ?? 'Không chuyển được đơn hàng.');
      await reload();
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Không chuyển được đơn hàng.');
      return false;
    }
  }

  return { orders, trash, error, loading, reload, updateOrder, moveOrder };
}
