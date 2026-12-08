import type { CartItem } from '../types/catalog';
import type { CustomerCheckoutInfo, OrderRecord } from '../types/order';
import { ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS } from '../types/order';

const vndFormatter = new Intl.NumberFormat('vi-VN');

/**
 * Format integer VNĐ price cleanly with tabular numerals in UI (e.g. 185.000₫)
 */
export function formatVnd(amount: number): string {
  return `${vndFormatter.format(Math.round(amount))}₫`;
}

/**
 * Format price range for multi-variant product cards
 */
export function formatPriceRange(minVnd: number, maxVnd: number): string {
  if (minVnd === maxVnd) {
    return formatVnd(minVnd);
  }
  return `Từ ${formatVnd(minVnd)}`;
}

/**
 * Format ISO timestamp into Vietnamese readable date/time (e.g. 30/11/2026 · 18:05)
 */
export function formatDateTimeVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

export function formatShortDateVi(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} · ${hh}:${min}`;
}

/**
 * Normalize Vietnamese strings for accent-insensitive search matching
 */
export function normalizeVietnamese(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

/**
 * Return direct public image URL only (private Drive files use the neutral placeholder).
 */
export function resolveCatalogImageUrl(url: string): string {
  return url || '';
}

/**
 * Format DRAFT order message from Cart (when customer copies without submitting to system).
 * Explicitly marked as ĐƠN NHÁP per Emlee Order workflow.
 */
export function formatDraftOrderMessage(
  items: CartItem[],
  customer: Partial<CustomerCheckoutInfo>,
  brandName = 'Emlee Order'
): string {
  const lines: string[] = [];
  lines.push(`[ĐƠN NHÁP - CHƯA GỬI HỆ THỐNG] ${brandName.toUpperCase()}`);
  lines.push('------------------------------');

  if (customer.customerName?.trim()) {
    lines.push(`Khách hàng: ${customer.customerName.trim()}`);
  }
  if (customer.customerPhone?.trim()) {
    lines.push(`SĐT: ${customer.customerPhone.trim()}`);
  }
  if (customer.customerSocial?.trim()) {
    lines.push(`Facebook/Zalo: ${customer.customerSocial.trim()}`);
  }
  if (customer.shippingAddress?.trim()) {
    lines.push(`Địa chỉ: ${customer.shippingAddress.trim()}`);
  }
  if (
    customer.customerName?.trim() ||
    customer.customerPhone?.trim() ||
    customer.customerSocial?.trim() ||
    customer.shippingAddress?.trim()
  ) {
    lines.push('------------------------------');
  }

  let totalItems = 0;
  let totalAmount = 0;

  items.forEach((item, index) => {
    const lineTotal = item.priceVnd * item.quantity;
    totalItems += item.quantity;
    totalAmount += lineTotal;
    lines.push(`${index + 1}. ${item.productName}`);
    lines.push(`   Phân loại: ${item.variantName}`);
    lines.push(`   SL: ${item.quantity} x ${formatVnd(item.priceVnd)} = ${formatVnd(lineTotal)}`);
  });

  lines.push('------------------------------');
  lines.push(`Tổng số lượng: ${totalItems} món`);
  lines.push(`Thiệt hại tạm tính: ${formatVnd(totalAmount)}`);
  lines.push('(Chưa tính phí đưa đồ ngon về tận nhà nha!)');

  if (customer.customerNote?.trim()) {
    lines.push(`Ghi chú: ${customer.customerNote.trim()}`);
  }

  lines.push('');
  lines.push('Lưu ý: Đây là đơn nháp copy trực tiếp từ giỏ hàng, chưa ghi vào hệ thống.');

  return lines.join('\n');
}

/**
 * Format SUBMITTED order message (from Order Success Screen & Admin Detail).
 * Includes official Order Code, customer info, shipping fee (if set), and status.
 */
export function formatConfirmedOrderMessage(order: OrderRecord, brandName = 'Emlee Order'): string {
  const lines: string[] = [];
  lines.push(`ĐƠN ORDER — ${brandName.toUpperCase()}`);
  lines.push(`Mã đơn: ${order.order_id}${order.is_demo ? ' (Đơn thử nghiệm)' : ''}`);
  lines.push(`Ngày đặt: ${formatDateTimeVi(order.created_at)}`);
  lines.push(
    `Trạng thái: ${ORDER_STATUS_LABELS[order.order_status]} · ${PAYMENT_STATUS_LABELS[order.payment_status]}`
  );
  lines.push('------------------------------');
  lines.push(`Khách hàng: ${order.customer_name}`);
  lines.push(`SĐT: ${order.customer_phone}`);
  if (order.customer_social) {
    lines.push(`Facebook/Zalo: ${order.customer_social}`);
  }
  if (order.shipping_address) {
    lines.push(`Địa chỉ: ${order.shipping_address}`);
  }
  lines.push('------------------------------');

  order.items.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.product_name}`);
    lines.push(`   Phân loại: ${item.variant_name}`);
    lines.push(
      `   SL: ${item.quantity} x ${formatVnd(item.unit_price_vnd)} = ${formatVnd(item.line_total_vnd)}`
    );
  });

  lines.push('------------------------------');
  lines.push(`Tổng số lượng: ${order.total_quantity} món`);
  lines.push(`Tiền hàng: ${formatVnd(order.subtotal_vnd)}`);
  if (order.shipping_fee_vnd > 0) {
    lines.push(`Phí ship: ${formatVnd(order.shipping_fee_vnd)}`);
    lines.push(`Tổng cộng: ${formatVnd(order.total_vnd)}`);
  } else {
    lines.push(`Thiệt hại tạm tính: ${formatVnd(order.subtotal_vnd)}`);
    lines.push('(Chưa tính phí đưa đồ ngon về tận nhà nha!)');
  }

  if (order.customer_note) {
    lines.push(`Ghi chú: ${order.customer_note}`);
  }

  lines.push('');
  lines.push('Nhờ Emlee kiểm tra và xác nhận mã đơn này giúp mình nha!');

  return lines.join('\n');
}

/**
 * Resilient clipboard helper with execCommand fallback for sandboxed iframes
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
