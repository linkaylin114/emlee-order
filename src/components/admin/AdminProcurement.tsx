import { useState } from 'react';
import type { OrderRecord } from '../../types/order';
import { formatDateTimeVi } from '../../utils/format';

type ProductLine = { name: string; variant: string; sku: string; quantity: number };
type Batch = { closedAt: string; orderIds: string[]; lines: ProductLine[] };
const storageKey = 'emlee-admin-procurement-batches-v1';
const button = 'rounded-md border border-[#ddc9b7] px-3 py-2 text-sm font-semibold hover:bg-[#f7f1ea] disabled:opacity-50';

function summarize(orders: OrderRecord[]): ProductLine[] {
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

function readBatches(): Batch[] {
  try { return JSON.parse(localStorage.getItem(storageKey) ?? '[]'); } catch { return []; }
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function AdminProcurement({ orders, unavailable }: { orders: OrderRecord[]; unavailable: boolean }) {
  const [batches, setBatches] = useState(readBatches);
  const [selection, setSelection] = useState('');
  const [notice, setNotice] = useState('');
  const closedOrders = new Set(batches.flatMap((batch) => batch.orderIds));
  const confirmed = orders.filter((order) => order.order_status === 'confirmed' && !closedOrders.has(order.order_id));
  const batch = batches.find((entry) => entry.closedAt === selection);
  const lines = batch?.lines ?? summarize(confirmed);
  const orderCount = batch?.orderIds.length ?? confirmed.length;
  const total = lines.reduce((sum, line) => sum + line.quantity, 0);
  const max = lines[0]?.quantity || 1;

  async function copyList() {
    const message = ['DANH SÁCH GOM HÀNG', `${orderCount} đơn · ${lines.length} phân loại · ${total} món`, '',
      ...lines.map(({ name, variant, quantity }) => `${name} · ${variant} ×${quantity}`)].join('\n');
    try {
      await navigator.clipboard.writeText(message);
      setNotice('Đã copy danh sách gom hàng.');
    } catch {
      setNotice('Không copy được danh sách. Bạn có thể tải file CSV.');
    }
  }

  function downloadList() {
    const rows = [['Sản phẩm', 'Phân loại', 'Mã phân loại', 'Số lượng'],
      ...lines.map(({ name, variant, sku, quantity }) => [name, variant, sku, quantity])];
    const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'emlee-gom-hang.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function closeBatch() {
    if (!window.confirm(`Chốt đợt nhập cho ${orderCount} đơn đã xác nhận?`)) return;
    const saved = readBatches();
    const savedOrders = new Set(saved.flatMap((entry) => entry.orderIds));
    if (confirmed.some((order) => savedOrders.has(order.order_id))) {
      setBatches(saved);
      setNotice('Danh sách đã thay đổi ở tab khác. Bạn kiểm tra lại trước khi chốt nhé.');
      return;
    }
    const next = { closedAt: new Date().toISOString(), orderIds: confirmed.map((order) => order.order_id), lines };
    try {
      localStorage.setItem(storageKey, JSON.stringify([next, ...saved]));
      setBatches([next, ...saved]);
      setSelection(next.closedAt);
      setNotice('Đã chốt đợt nhập hàng.');
    } catch {
      setNotice('Trình duyệt không lưu được đợt nhập hàng.');
    }
  }

  return (
    <section className="m-4 rounded-xl border border-[#e5d7c9] bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Gom hàng</h1>
          <p className="mt-1 text-sm">Gom sản phẩm theo từng phân loại từ các đơn đã xác nhận.</p>
        </div>
        <select aria-label="Đợt nhập hàng" className={button} value={selection}
          onChange={(event) => { setSelection(event.target.value); setNotice(''); }}>
          <option value="">Đợt đang gom</option>
          {batches.map((entry) => (
            <option key={entry.closedAt} value={entry.closedAt}>Đã chốt · {formatDateTimeVi(entry.closedAt)}</option>
          ))}
        </select>
      </div>

      <dl className="my-5 grid grid-cols-3 gap-2 rounded-md bg-[#f7f1ea] p-3 sm:p-4">
        {[['Đơn hàng', orderCount], ['Phân loại', lines.length], ['Tổng số món', total]].map(([label, value]) => (
          <div key={label}><dt className="text-xs sm:text-sm">{label}</dt><dd className="mt-1 text-xl font-bold">{value}</dd></div>
        ))}
      </dl>

      {lines.length ? (
        <ul className="space-y-4">
          {lines.map((line, index) => (
            <li key={index}>
              <div className="flex justify-between gap-3">
                <div><p className="font-semibold">{line.name}</p><p className="text-sm text-[#75594b]">{line.variant}</p></div>
                <span className="shrink-0 font-bold">×{line.quantity}</span>
              </div>
              <div aria-hidden="true" className="mt-2 h-1.5 rounded-full bg-[#f3e8df]">
                <div className="h-full rounded-full bg-[#638cb5]" style={{ width: `${line.quantity / max * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm">{unavailable ? 'Danh sách đơn hàng chưa sẵn sàng.' : 'Chưa có đơn đã xác nhận cần gom.'}</p>}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-[#e5d7c9] pt-4">
        <button type="button" className={button} disabled={!lines.length} onClick={() => void copyList()}>Copy danh sách</button>
        <button type="button" className={button} disabled={!lines.length} onClick={downloadList}>Tải CSV cho Excel</button>
        {!batch && <button type="button" className="rounded-md bg-[#902e25] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={!lines.length || unavailable} onClick={closeBatch}>Chốt đợt nhập hàng</button>}
      </div>
      <p className="mt-3 text-xs text-[#75594b]">Lịch sử đợt đã chốt được lưu trên trình duyệt này.</p>
      {notice && <p className="mt-2 text-sm font-semibold" role="status">{notice}</p>}
    </section>
  );
}
