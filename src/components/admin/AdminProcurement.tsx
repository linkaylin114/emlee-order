import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { procurementKey, restoreBatchOrders, summarize, type ProcurementBatch } from '../../utils/procurement';
import type { OrderRecord } from '../../types/order';
import { formatDateTimeVi } from '../../utils/format';

type LegacyBatch = { closedAt: string; orderIds: string[]; lines: ProcurementBatch['lines'] };
const storageKey = 'emlee-admin-procurement-batches-v1';
const button = 'rounded-md border border-[#ddc9b7] px-3 py-2 text-sm font-semibold hover:bg-[#f7f1ea] disabled:opacity-50';

function readLocalHistory(): ProcurementBatch[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as LegacyBatch[];
    return saved.map((entry) => ({ id: entry.closedAt, closed_at: entry.closedAt, order_ids: entry.orderIds, lines: entry.lines }));
  } catch {
    return [];
  }
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function AdminProcurement({ admin, orders, unavailable }: { admin: User; orders: OrderRecord[]; unavailable: boolean }) {
  const [batches, setBatches] = useState<ProcurementBatch[]>([]);
  const [localHistory] = useState(readLocalHistory);
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/admin/procurement', {
        signal, headers: { Authorization: `Bearer ${await admin.getIdToken()}` },
      });
      const data = await response.json() as { batches?: ProcurementBatch[] };
      if (!response.ok || !data.batches) throw new Error('Không tải được lịch sử.');
      if (!signal?.aborted) {
        setBatches(data.batches);
        setHistoryStatus('ready');
      }
    } catch {
      if (!signal?.aborted) setHistoryStatus('error');
    }
  }, [admin]);

  useEffect(() => {
    const controller = new AbortController();
    void loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);
  const [selection, setSelection] = useState('');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState('');
  const fullyClosed = new Set(batches.filter((entry) => !entry.item_ids).flatMap((entry) => entry.order_ids));
  const history = [...batches, ...localHistory.filter((entry) => !entry.order_ids.every((id) => fullyClosed.has(id)))];
  const closedOrders = new Set(history.filter((entry) => !entry.item_ids).flatMap((entry) => entry.order_ids));
  const closedItems = new Set(batches.flatMap((entry) => entry.item_ids ?? []));
  const confirmed = orders.filter((order) => order.order_status === 'confirmed' && !closedOrders.has(order.order_id))
    .map((order) => ({ ...order, items: order.items.filter((item) => !closedItems.has(item.order_item_id)) }));
  const selectedOrders = confirmed.map((order) => ({
    ...order, items: order.items.filter((item) => !excluded.has(procurementKey(item))),
  })).filter((order) => order.items.length);
  const batch = history.find((entry) => entry.id === selection);
  const visibleLines = batch ? restoreBatchOrders(batch, orders) : summarize(confirmed);
  const lines = batch ? visibleLines : visibleLines.filter((line) => !excluded.has(line.key!));
  const orderCount = batch?.order_ids.length ?? selectedOrders.length;
  const total = lines.reduce((sum, line) => sum + line.quantity, 0);
  const max = visibleLines[0]?.quantity || 1;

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

  async function closeBatch(legacy?: ProcurementBatch) {
    if (saving || !window.confirm(legacy ? 'Đồng bộ đợt đã chốt này lên lịch sử chung?' : `Chốt đợt nhập cho ${orderCount} đơn đã xác nhận?`)) return;
    setSaving(true);
    try {
      const response = await fetch('/api/admin/procurement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await admin.getIdToken()}` },
        body: JSON.stringify(legacy
          ? { orderIds: legacy.order_ids, closedAt: legacy.closed_at, lines: legacy.lines }
          : { orderIds: selectedOrders.map((order) => order.order_id), itemIds: selectedOrders.flatMap((order) => order.items.map((item) => item.order_item_id)) }),
      });
      const data = await response.json() as { batch?: ProcurementBatch; error?: string };
      if (!response.ok || !data.batch) throw new Error(data.error ?? 'Chưa chốt được đợt nhập hàng.');
      const saved = data.batch;
      setBatches((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
      setSelection(saved.id);
      if (!legacy) setExcluded(new Set());
      setNotice(legacy ? 'Đã đồng bộ đợt gom cũ.' : 'Đã chốt đợt nhập hàng và lưu lên Supabase.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Chưa chốt được đợt nhập hàng.');
      await loadHistory();
    } finally {
      setSaving(false);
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
          {history.map((entry) => (
            <option key={entry.id} value={entry.id}>{entry.id === entry.closed_at ? 'Đã chốt trên máy này' : 'Đã chốt'} · {formatDateTimeVi(entry.closed_at)}</option>
          ))}
        </select>
      </div>

      <dl className="my-5 grid grid-cols-3 gap-2 rounded-md bg-[#f7f1ea] p-3 sm:p-4">
        {[['Đơn hàng', orderCount], ['Phân loại', lines.length], ['Tổng số món', total]].map(([label, value]) => (
          <div key={label}><dt className="text-xs sm:text-sm">{label}</dt><dd className="mt-1 text-xl font-bold">{value}</dd></div>
        ))}
      </dl>

      {!batch && visibleLines.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="mr-auto text-sm">Đã chọn {lines.length}/{visibleLines.length} phân loại</span>
          <button type="button" className={button} disabled={saving || lines.length === visibleLines.length}
            onClick={() => setExcluded(new Set())}>Chọn tất cả</button>
          <button type="button" className={button} disabled={saving || !lines.length}
            onClick={() => setExcluded(new Set(visibleLines.map((line) => line.key!)))}>Bỏ chọn tất cả</button>
        </div>
      )}

      {visibleLines.length ? (
        <ul className="space-y-4">
          {visibleLines.map((line, index) => (
            <li key={line.key ?? index}>
              {!batch && (
                <label className="mb-1 inline-flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={!excluded.has(line.key!)} disabled={saving}
                    aria-label={`Gom ${line.name} · ${line.variant}`}
                    onChange={(event) => {
                      const key = line.key!;
                      const checked = event.target.checked;
                      setExcluded((current) => {
                        const next = new Set(current);
                        if (checked) next.delete(key);
                        else next.add(key);
                        return next;
                      });
                    }} />
                  Chọn gom
                </label>
              )}
              <div className="flex justify-between gap-3">
                <div><p className="font-semibold">{line.name}</p><p className="text-sm text-[#75594b]">{line.variant}</p></div>
                <span className="shrink-0 font-bold">×{line.quantity}</span>
              </div>
              {batch && (
                <div className="mt-2 text-sm text-[#75594b]">
                  {line.orders?.length ? (
                    <>
                      <p className="font-semibold">Đơn hàng</p>
                      <ul className="mt-1 flex flex-wrap gap-2">
                        {line.orders.map((entry) => (
                          <li key={entry.order_id} className="rounded-md bg-[#f7f1ea] px-2 py-1">
                            {entry.order_id} · ×{entry.quantity}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : <p>Chưa đủ dữ liệu để đối chiếu mã đơn.</p>}
                </div>
              )}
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
        {batch && batch.id === batch.closed_at && <button type="button" className={button}
          disabled={saving || historyStatus !== 'ready'} onClick={() => void closeBatch(batch)}>Đồng bộ đợt cũ</button>}
        {!batch && <button type="button" className="rounded-md bg-[#902e25] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={!lines.length || unavailable || saving || historyStatus !== 'ready'} onClick={() => void closeBatch()}>Chốt đợt nhập hàng</button>}
      </div>
      {historyStatus === 'loading' && <p className="mt-3 text-sm" role="status">Đang tải lịch sử gom hàng…</p>}
      {historyStatus === 'error' && (
        <p className="mt-3 text-sm" role="alert">Không tải được lịch sử gom hàng.{' '}
          <button type="button" className="underline" onClick={() => void loadHistory()}>Thử lại</button>
        </p>
      )}
      {notice && <p className="mt-2 text-sm font-semibold" role="status">{notice}</p>}
    </section>
  );
}
