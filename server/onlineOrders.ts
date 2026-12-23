import { summarize, type ProcurementBatch, type ProductLine } from '../src/utils/procurement';
import { ORDER_STATUS_LIST, PAYMENT_STATUS_LIST, type OrderRecord } from '../src/types/order';
import type { CartPriceUpdate, CatalogPayload } from '../src/types/catalog';
import { supabaseRequest } from './supabaseCatalogStorage';

const endpoint = '/rest/v1/emlee_orders';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const code = /^EML-\d{6}-[A-F0-9]{12}$/;
type Row = { record: OrderRecord; revision: number; trashed_at?: string | null };
const retentionMs = 30 * 24 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store, private' } });
}

async function readBody(request: Request, maxBytes = 32768) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const value: unknown = JSON.parse(text + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function select(query: string) {
  const response = await supabaseRequest(endpoint + query);
  if (!response.ok) throw new Error(`Could not read orders (${response.status}).`);
  return await response.json() as Row[];
}

export async function submitOnlineOrder(request: Request, loadCatalog: () => Promise<CatalogPayload>) {
  const body = await readBody(request);
  if (!body || typeof body.requestId !== 'string' || !uuid.test(body.requestId) || !Array.isArray(body.items) ||
      !body.items.length || body.items.length > 50 || !body.customer || typeof body.customer !== 'object' ||
      Array.isArray(body.customer)) return json({ error: 'Thông tin đơn hàng không hợp lệ.' }, 400);

  const info = body.customer as Record<string, unknown>;
  const fields = { customerName: 120, customerPhone: 40, customerSocial: 240, shippingAddress: 500, customerNote: 1000 };
  for (const [key, limit] of Object.entries(fields)) {
    if (typeof info[key] !== 'string' || info[key].trim().length > limit) return json({ error: 'Thông tin liên hệ không hợp lệ.' }, 400);
  }
  const name = (info.customerName as string).trim();
  const phone = (info.customerPhone as string).trim();
  if (!name || !/^[+()0-9.\s-]+$/.test(phone) || !/^\d{9,12}$/.test(phone.replace(/\D/g, ''))) {
    return json({ error: 'Vui lòng nhập tên và số điện thoại hợp lệ.' }, 400);
  }

  const requestId = body.requestId.toLowerCase();
  const existing = await select(`?request_id=eq.${requestId}&select=record&limit=1`);
  if (existing.length) return json({ order: { ...existing[0].record, admin_note: '' } });

  const catalog = await loadCatalog();
  const now = new Date().toISOString();
  const orderId = `EML-${now.slice(2, 10).replaceAll('-', '')}-${requestId.replaceAll('-', '').slice(20).toUpperCase()}`;
  const items: OrderRecord['items'] = [];
  const seen = new Set<string>();
  const priceUpdates: CartPriceUpdate[] = [];
  for (const row of body.items) {
    if (!row || typeof row.productId !== 'string' || typeof row.variantId !== 'string' ||
        !Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 99) {
      return json({ error: 'Sản phẩm hoặc số lượng không hợp lệ.' }, 400);
    }
    const key = JSON.stringify([row.productId, row.variantId]);
    if (seen.has(key)) return json({ error: 'Sản phẩm bị trùng trong đơn.' }, 400);
    seen.add(key);
    const product = catalog.products.find((entry) => entry.product_id === row.productId && entry.is_active);
    const variant = product?.variants.find((entry) => entry.variant_id === row.variantId && entry.in_stock);
    if (!product || !variant) return json({ error: 'Một món trong giỏ đã hết hàng hoặc thay đổi. Vui lòng kiểm tra lại.' }, 409);
    if (row.priceVnd !== variant.price_vnd) {
      priceUpdates.push({ productId: product.product_id, variantId: variant.variant_id, priceVnd: variant.price_vnd });
    }
    items.push({
      order_item_id: `${orderId}-I${items.length + 1}`, order_id: orderId, product_id: product.product_id,
      variant_id: variant.variant_id, product_name: product.name, brand: product.brand, variant_name: variant.variant_name,
      image_url: product.images.find((image) => image.image_id === variant.image_id)?.url ?? product.images[0]?.url ?? '',
      unit_price_vnd: variant.price_vnd, quantity: row.quantity, line_total_vnd: variant.price_vnd * row.quantity,
    });
  }
  if (priceUpdates.length) {
    return json({
      error: 'Giỏ hàng đã cập nhật giá mới. Bạn xem lại tổng tiền rồi bấm gửi đơn nhé.',
      priceUpdates,
    }, 409);
  }

  const subtotal = items.reduce((sum, item) => sum + item.line_total_vnd, 0);
  const order: OrderRecord = {
    order_id: orderId, created_at: now, updated_at: now, customer_name: name, customer_phone: phone,
    customer_social: (info.customerSocial as string).trim(), shipping_address: (info.shippingAddress as string).trim(),
    customer_note: (info.customerNote as string).trim(), admin_note: '', subtotal_vnd: subtotal, shipping_fee_vnd: 0,
    total_vnd: subtotal, total_quantity: items.reduce((sum, item) => sum + item.quantity, 0),
    order_status: 'pending', payment_status: 'unpaid', is_demo: false, sync_status: 'synced', items,
  };
  const response = await supabaseRequest(endpoint + '?on_conflict=request_id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ request_id: requestId, order_code: orderId, created_at: now, record: order }),
  });
  if (!response.ok) throw new Error(`Could not create order (${response.status}).`);
  const records = await response.json() as Row[];
  if (records.length) return json({ order: records[0].record }, 201);
  const [saved] = await select(`?request_id=eq.${requestId}&select=record&limit=1`);
  if (!saved) throw new Error('Could not confirm saved order.');
  return json({ order: { ...saved.record, admin_note: '' } });
}

export async function manageOnlineOrders(request: Request) {
  if (request.method === 'GET') {
    const orders: OrderRecord[] = [];
    const trash: { order: OrderRecord; expiresAt: string }[] = [];
    for (let offset = 0; ; offset += 500) {
      const rows = await select(`?select=record,trashed_at&order=created_at.desc,order_code.desc&limit=500&offset=${offset}`);
      for (const { record, trashed_at } of rows) {
        if (!trashed_at) orders.push(record);
        else {
          const expiresAt = new Date(Date.parse(trashed_at) + retentionMs);
          if (expiresAt.getTime() > Date.now()) trash.push({ order: record, expiresAt: expiresAt.toISOString() });
        }
      }
      if (rows.length < 500) return json({ orders, trash });
    }
  }

  const body = await readBody(request);
  if (!body || typeof body.orderId !== 'string' || !code.test(body.orderId)) {
    return json({ error: 'Mã đơn không hợp lệ.' }, 400);
  }
  if (body.action === 'trash' || body.action === 'restore') {
    const restoring = body.action === 'restore';
    const query = `?order_code=eq.${body.orderId}`;
    const [saved] = await select(query + '&select=revision,trashed_at');
    if (!saved) return json({ error: 'Không tìm thấy đơn hàng.' }, 404);
    if (restoring && saved.trashed_at && Date.parse(saved.trashed_at) + retentionMs <= Date.now()) {
      return json({ error: 'Đơn đã hết thời hạn khôi phục.' }, 409);
    }
    if (Boolean(saved.trashed_at) !== restoring) return json({ ok: true });
    const response = await supabaseRequest(endpoint + query + `&revision=eq.${saved.revision}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ trashed_at: restoring ? null : new Date().toISOString(), revision: saved.revision + 1 }),
    });
    if (!response.ok) throw new Error(`Could not move order (${response.status}).`);
    const rows = await response.json() as Row[];
    return rows.length ? json({ ok: true }) : json({ error: 'Đơn vừa thay đổi. Vui lòng thử lại.' }, 409);
  }
  if (!body.patch || typeof body.patch !== 'object' || Array.isArray(body.patch)) {
    return json({ error: 'Nội dung cập nhật không hợp lệ.' }, 400);
  }
  const patch = body.patch as Partial<OrderRecord>;
  if ((patch.order_status !== undefined && !ORDER_STATUS_LIST.includes(patch.order_status)) ||
      (patch.payment_status !== undefined && !PAYMENT_STATUS_LIST.includes(patch.payment_status)) ||
      (patch.shipping_fee_vnd !== undefined && (!Number.isSafeInteger(patch.shipping_fee_vnd) ||
        patch.shipping_fee_vnd < 0 || patch.shipping_fee_vnd > 100000000)) ||
      (patch.admin_note !== undefined && (typeof patch.admin_note !== 'string' || patch.admin_note.length > 4000))) {
    return json({ error: 'Thông tin cập nhật không hợp lệ.' }, 400);
  }
  const query = `?order_code=eq.${body.orderId}`;
  const [saved] = await select(query + '&trashed_at=is.null&select=record,revision');
  if (!saved) return json({ error: 'Không tìm thấy đơn hàng.' }, 404);

  const shipping = patch.shipping_fee_vnd ?? saved.record.shipping_fee_vnd;
  const order: OrderRecord = {
    ...saved.record, updated_at: new Date().toISOString(), shipping_fee_vnd: shipping,
    total_vnd: saved.record.subtotal_vnd + shipping, order_status: patch.order_status ?? saved.record.order_status,
    payment_status: patch.payment_status ?? saved.record.payment_status, admin_note: patch.admin_note ?? saved.record.admin_note,
  };
  const response = await supabaseRequest(endpoint + query + `&revision=eq.${saved.revision}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ record: order, revision: saved.revision + 1 }),
  });
  if (!response.ok) throw new Error(`Could not update order (${response.status}).`);
  const rows = await response.json() as Row[];
  return rows.length ? json({ order: rows[0].record }) : json({ error: 'Đơn vừa được cập nhật. Vui lòng tải lại và thử lại.' }, 409);
}

function isHistoricalLine(value: unknown): value is ProductLine {
  if (!value || typeof value !== 'object') return false;
  const line = value as Record<string, unknown>;
  return typeof line.name === 'string' && line.name.length > 0 && line.name.length <= 500 &&
    typeof line.variant === 'string' && line.variant.length <= 500 &&
    typeof line.sku === 'string' && line.sku.length <= 500 &&
    typeof line.quantity === 'number' && Number.isSafeInteger(line.quantity) && line.quantity > 0;
}

const batchEndpoint = '/rest/v1/emlee_procurement_batches';

export async function manageProcurement(request: Request) {
  if (request.method === 'GET') {
    const batches: ProcurementBatch[] = [];
    for (let offset = 0; ; offset += 500) {
      const response = await supabaseRequest(batchEndpoint +
        `?select=id,closed_at,order_ids,lines,item_ids&order=closed_at.desc,id.desc&limit=500&offset=${offset}`);
      if (!response.ok) return json({ error: 'Không tải được lịch sử gom hàng.' }, 503);
      const page = await response.json() as ProcurementBatch[];
      batches.push(...page);
      if (page.length < 500) return json({ batches });
    }
  }

  const body = await readBody(request, 1024 * 1024);
  const ids: unknown[] = Array.isArray(body?.orderIds) ? body.orderIds : [];
  if (!ids.length || ids.length > 1000 || new Set(ids).size !== ids.length ||
      !ids.every((id): id is string => typeof id === 'string' && code.test(id))) {
    return json({ error: 'Danh sách mã đơn không hợp lệ hoặc vượt quá 1.000 đơn.' }, 400);
  }

  const historical = body?.closedAt !== undefined;
  const closedAt = body?.closedAt;
  const historicalLines = body?.lines;
  const itemIds = body?.itemIds;
  const partial = !historical && itemIds !== undefined;
  if (partial && (!Array.isArray(itemIds) || !itemIds.length || itemIds.length > 20000 ||
      new Set(itemIds).size !== itemIds.length ||
      !itemIds.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 200))) {
    return json({ error: 'Danh sách sản phẩm cần gom không hợp lệ.' }, 400);
  }
  if (historical && (typeof closedAt !== 'string' || !Number.isFinite(Date.parse(closedAt)) ||
      Date.parse(closedAt) > Date.now() || !Array.isArray(historicalLines) ||
      !historicalLines.length || !historicalLines.every(isHistoricalLine))) {
    return json({ error: 'Đợt gom cũ không hợp lệ.' }, 400);
  }

  const rows: Row[] = [];
  const activeFilter = historical ? '' : '&trashed_at=is.null';
  for (let offset = 0; offset < ids.length; offset += 100) {
    rows.push(...await select(`?order_code=in.(${ids.slice(offset, offset + 100).join(',')})${activeFilter}&select=record,revision`));
  }
  const conflict = () => json({ error: 'Danh sách đơn đã thay đổi hoặc có đơn đã được chốt. Vui lòng kiểm tra lại.' }, 409);
  if (rows.length !== ids.length || (!historical && rows.some(({ record }) => record.order_status !== 'confirmed'))) return conflict();

  const selected = new Set<string>(partial ? itemIds as string[] : []);
  const batchOrders = rows.map(({ record }) => partial
    ? { ...record, items: record.items.filter((item) => selected.has(item.order_item_id)) }
    : record);
  if (partial && (batchOrders.some((order) => !order.items.length) ||
      batchOrders.reduce((count, order) => count + order.items.length, 0) !== selected.size)) return conflict();

  const response = await supabaseRequest('/rest/v1/rpc/emlee_close_procurement_selection', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_orders: rows.map(({ record, revision }) => ({ order_code: record.order_id, revision })),
      p_lines: historical
        ? (historicalLines as ProductLine[]).map(({ name, variant, sku, quantity }) => ({ name, variant, sku, quantity }))
        : summarize(batchOrders),
      p_closed_at: historical ? closedAt : null,
      p_item_ids: partial ? itemIds : null,
    }),
  });
  if (response.status === 409) return conflict();
  if (!response.ok) return json({ error: 'Chưa lưu được đợt nhập hàng.' }, 503);
  return json({ batch: await response.json() as ProcurementBatch }, 201);
}
