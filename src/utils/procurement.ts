import type { OrderRecord } from '../types/order';

export type ProductLine = { name: string; variant: string; sku: string; quantity: number };
export type ProcurementBatch = { id: string; closed_at: string; order_ids: string[]; lines: ProductLine[] };

export function summarize(orders: OrderRecord[]): ProductLine[] {
  const lines = new Map<string, ProductLine>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = JSON.stringify([item.product_id || item.product_name, item.variant_id || item.variant_name]);
      const line = lines.get(key);
      if (line) line.quantity += item.quantity;
      else lines.set(key, {
        name: item.product_name, variant: item.variant_name, sku: item.variant_id, quantity: item.quantity,
      });
    }
  }
  return [...lines.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
}
