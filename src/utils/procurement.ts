import type { OrderItemRow, OrderRecord } from '../types/order';

type OrderQuantity = { order_id: string; quantity: number };
export type ProductLine = {
  name: string;
  variant: string;
  sku: string;
  quantity: number;
  key?: string;
  orders?: OrderQuantity[];
};
export type ProcurementBatch = { id: string; closed_at: string; order_ids: string[]; lines: ProductLine[]; item_ids?: string[] | null };

export function procurementKey(item: OrderItemRow): string {
  return JSON.stringify([item.product_id || item.product_name, item.variant_id || item.variant_name]);
}

export function summarize(orders: OrderRecord[]): ProductLine[] {
  const lines = new Map<string, ProductLine>();
  const quantities = new Map<string, Map<string, number>>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = procurementKey(item);
      const line = lines.get(key);
      const byOrder = quantities.get(key) ?? new Map<string, number>();
      byOrder.set(order.order_id, (byOrder.get(order.order_id) ?? 0) + item.quantity);
      quantities.set(key, byOrder);
      if (line) line.quantity += item.quantity;
      else lines.set(key, {
        key, name: item.product_name, variant: item.variant_name, sku: item.variant_id, quantity: item.quantity,
      });
    }
  }
  return [...lines.entries()].map(([key, line]) => ({
    ...line,
    orders: Array.from(quantities.get(key)!, ([order_id, quantity]) => ({ order_id, quantity })),
  })).sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
}

export function restoreBatchOrders(batch: ProcurementBatch, orders: OrderRecord[]): ProductLine[] {
  if (batch.lines.every((line) => line.orders)) return batch.lines;

  const orderIds = new Set(batch.order_ids);
  const itemIds = batch.item_ids ? new Set(batch.item_ids) : null;
  const batchOrders = orders.filter((order) => orderIds.has(order.order_id));
  if (batchOrders.length !== orderIds.size) return batch.lines;

  const selected = itemIds ? batchOrders.map((order) => ({
    ...order, items: order.items.filter((item) => itemIds.has(item.order_item_id)),
  })) : batchOrders;
  if (itemIds && selected.reduce((count, order) => count + order.items.length, 0) !== itemIds.size) {
    return batch.lines;
  }

  const totals = summarize(selected);
  return batch.lines.map((line) => {
    if (line.orders) return line;
    const matches = totals.filter((candidate) => line.key ? candidate.key === line.key
      : candidate.name === line.name && candidate.variant === line.variant && candidate.sku === line.sku);
    const [match] = matches;
    return matches.length === 1 && match.quantity === line.quantity ? { ...line, orders: match.orders } : line;
  });
}
