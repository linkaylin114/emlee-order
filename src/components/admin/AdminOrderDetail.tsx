import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Save } from 'lucide-react';
import type { OrderRecord, OrderStatus, PaymentStatus } from '../../types/order';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LIST,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_LIST,
} from '../../types/order';
import type { OrderUpdatePatch } from '../../hooks/useOrders';
import {
  copyTextToClipboard,
  formatConfirmedOrderMessage,
  formatDateTimeVi,
  formatVnd,
} from '../../utils/format';
import { ProductImage } from '../ProductImage';
import { OrderStatusLabel, PaymentStatusLabel } from './OrderStatusBadge';

interface AdminOrderDetailProps {
  order: OrderRecord;
  onBack: () => void;
  onSave: (orderId: string, patch: OrderUpdatePatch) => void;
}

const SHIPPING_PRESETS = [0, 20000, 25000, 30000, 35000];

export function AdminOrderDetail({ order, onBack, onSave }: AdminOrderDetailProps) {
  const [orderStatus, setOrderStatus] = useState<OrderStatus>(order.order_status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.payment_status);
  const [shippingFeeInput, setShippingFeeInput] = useState<string>(String(order.shipping_fee_vnd));
  const [adminNote, setAdminNote] = useState<string>(order.admin_note);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);

  useEffect(() => {
    setOrderStatus(order.order_status);
    setPaymentStatus(order.payment_status);
    setShippingFeeInput(String(order.shipping_fee_vnd));
    setAdminNote(order.admin_note);
  }, [order]);

  useEffect(() => {
    setSavedNotice(false);
    setCopied(false);
    setCopyFallbackText(null);
  }, [order.order_id]);

  const parsedShippingFee = Math.min(
    10_000_000,
    Math.max(0, Number(shippingFeeInput.replace(/\D/g, '')) || 0)
  );
  const previewTotalVnd = order.subtotal_vnd + parsedShippingFee;

  const isDirty =
    orderStatus !== order.order_status ||
    paymentStatus !== order.payment_status ||
    parsedShippingFee !== order.shipping_fee_vnd ||
    adminNote.trim() !== order.admin_note;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(order.order_id, {
      order_status: orderStatus,
      payment_status: paymentStatus,
      shipping_fee_vnd: parsedShippingFee,
      admin_note: adminNote.trim(),
    });
    setShippingFeeInput(String(parsedShippingFee));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleCopyOrder = async () => {
    const draftOrderSnapshot: OrderRecord = {
      ...order,
      order_status: orderStatus,
      payment_status: paymentStatus,
      shipping_fee_vnd: parsedShippingFee,
      total_vnd: previewTotalVnd,
      admin_note: adminNote,
    };
    const message = formatConfirmedOrderMessage(draftOrderSnapshot);
    const ok = await copyTextToClipboard(message);
    if (ok) {
      setCopyFallbackText(null);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } else {
      setCopyFallbackText(message);
    }
  };

  const hasBeenUpdated = Boolean(order.updated_at && order.updated_at !== order.created_at);

  return (
    <div className="space-y-6">
      {/* Top Action & Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#43302E]/15">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#755E5B] hover:text-[#43302E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Quay lại danh sách đơn hàng</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#43302E] price-num">
              {order.order_id}
            </h1>
            <OrderStatusLabel status={order.order_status} />
            <PaymentStatusLabel status={order.payment_status} />
          </div>

          <p className="text-xs text-[#755E5B] price-num">
            Đặt lúc {formatDateTimeVi(order.created_at)}
            {hasBeenUpdated ? ` · Cập nhật ${formatDateTimeVi(order.updated_at)}` : ''}
            {order.is_demo ? ' · Đơn thử nghiệm (Demo)' : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyOrder}
          className="h-10 px-4 bg-white text-[#43302E] border border-[#43302E]/25 hover:border-[#43302E] hover:bg-[#FFF1B5]/60 rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Đã copy nội dung đơn' : 'Sao chép nội dung đơn'}</span>
        </button>
      </div>

      {/* Clipboard Fallback Box if Browser Blocks Auto-Copy */}
      {copyFallbackText && (
        <div className="bg-[#FFF1B5]/45 border border-[#43302E]/25 rounded-[4px] p-3.5">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-[#43302E]">
              Trình duyệt chưa cho tự động sao chép — bạn copy nội dung bên dưới:
            </span>
            <button
              type="button"
              onClick={() => setCopyFallbackText(null)}
              className="text-xs text-[#755E5B] hover:text-[#43302E] shrink-0 ml-2"
            >
              Ẩn
            </button>
          </div>
          <textarea
            readOnly
            rows={6}
            value={copyFallbackText}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full text-xs leading-relaxed text-[#43302E] bg-white border border-[#43302E]/15 p-2 rounded-[3px] focus:outline-none"
          />
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Customer Info + Product Items */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Customer Info */}
          <section className="bg-white border border-[#43302E]/18 rounded-[4px] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-[#C1DBE8]/35 border-b border-[#43302E]/15">
              <h2 className="text-sm font-bold text-[#43302E]">Thông tin khách hàng</h2>
            </div>

            <dl className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm">
              <div>
                <dt className="text-xs text-[#755E5B]">Tên khách hàng</dt>
                <dd className="mt-0.5 font-semibold text-[#43302E]">{order.customer_name}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#755E5B]">Số điện thoại</dt>
                <dd className="mt-0.5 font-semibold text-[#43302E] price-num">
                  {order.customer_phone}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#755E5B]">Facebook / Zalo</dt>
                <dd className="mt-0.5 text-[#43302E]">
                  {order.customer_social || <span className="text-[#755E5B]">Chưa cung cấp</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#755E5B]">Địa chỉ nhận hàng</dt>
                <dd className="mt-0.5 text-[#43302E]">
                  {order.shipping_address || <span className="text-[#755E5B]">Chưa cung cấp</span>}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-[#43302E]/10">
                <dt className="text-xs text-[#755E5B]">Ghi chú của khách</dt>
                <dd className="mt-0.5 text-[#43302E]">
                  {order.customer_note || <span className="text-[#755E5B]">Không có ghi chú</span>}
                </dd>
              </div>
            </dl>
          </section>

          {/* Ordered Items Table */}
          <section className="bg-white border border-[#43302E]/18 rounded-[4px] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-[#FAF9F7] border-b border-[#43302E]/15 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#43302E]">
                Danh sách sản phẩm ({order.total_quantity} món)
              </h2>
              <span className="text-xs text-[#755E5B]">Đơn vị: VNĐ</span>
            </div>

            <div className="divide-y divide-[#43302E]/12">
              {order.items.map((item) => (
                <div
                  key={item.order_item_id}
                  className="p-4 sm:px-5 flex items-start gap-3.5"
                >
                  <div className="w-16 h-16 shrink-0 bg-[#FAF9F7] border border-[#43302E]/15 rounded-[4px] overflow-hidden">
                    <ProductImage
                      src={item.image_url}
                      alt={item.product_name}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#755E5B]">{item.brand}</p>
                        <p className="text-sm font-semibold text-[#43302E] leading-snug">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-[#755E5B] mt-0.5">{item.variant_name}</p>
                      </div>

                      <div className="sm:text-right shrink-0 space-y-0.5">
                        <p className="text-xs text-[#755E5B] price-num">
                          {formatVnd(item.unit_price_vnd)} × {item.quantity}
                        </p>
                        <p className="text-sm font-bold text-[#43302E] price-num">
                          {formatVnd(item.line_total_vnd)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Cost Summary */}
            <div className="bg-[#FFF1B5]/35 border-t border-[#43302E]/15 px-4 sm:px-5 py-4 space-y-2 text-sm">
              <div className="flex items-center justify-between text-[#43302E]">
                <span>Tạm tính tiền hàng</span>
                <span className="font-semibold price-num">{formatVnd(order.subtotal_vnd)}</span>
              </div>
              <div className="flex items-center justify-between text-[#43302E]">
                <span>Phí ship</span>
                <span className="font-semibold price-num">{formatVnd(parsedShippingFee)}</span>
              </div>
              <div className="pt-2 border-t border-[#43302E]/20 flex items-baseline justify-between">
                <span className="font-bold text-[#43302E]">Tổng cộng</span>
                <span className="text-xl font-extrabold text-[#43302E] price-num">
                  {formatVnd(previewTotalVnd)}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Admin Update Controls */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 xl:col-span-4 bg-white border border-[#43302E]/20 rounded-[4px] overflow-hidden lg:sticky lg:top-20"
        >
          <div className="px-4 sm:px-5 py-3 bg-[#FFF1B5] border-b border-[#43302E]/15">
            <h2 className="text-sm font-bold text-[#43302E]">Cập nhật xử lý đơn hàng</h2>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* Order Status */}
            <div>
              <label
                htmlFor="admin-order-status"
                className="block text-xs font-bold text-[#43302E] mb-1.5"
              >
                Trạng thái đơn hàng
              </label>
              <select
                id="admin-order-status"
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E] cursor-pointer"
              >
                {ORDER_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Status */}
            <div>
              <label
                htmlFor="admin-payment-status"
                className="block text-xs font-bold text-[#43302E] mb-1.5"
              >
                Trạng thái thanh toán
              </label>
              <select
                id="admin-payment-status"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E] cursor-pointer"
              >
                {PAYMENT_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {PAYMENT_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            {/* Shipping Fee */}
            <div>
              <label
                htmlFor="admin-shipping-fee"
                className="block text-xs font-bold text-[#43302E] mb-1.5"
              >
                Phí ship (VNĐ)
              </label>
              <input
                id="admin-shipping-fee"
                type="number"
                inputMode="numeric"
                min={0}
                max={10000000}
                step={1000}
                value={shippingFeeInput}
                onChange={(e) => setShippingFeeInput(e.target.value.replace(/[^\d]/g, ''))}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] price-num focus:outline-none focus:border-[#43302E]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SHIPPING_PRESETS.map((fee) => (
                  <button
                    key={fee}
                    type="button"
                    onClick={() => setShippingFeeInput(String(fee))}
                    className={`px-2 py-1 text-[11px] font-semibold border rounded-[3px] price-num transition-colors ${
                      parsedShippingFee === fee
                        ? 'bg-[#43302E] text-white border-[#43302E]'
                        : 'bg-white text-[#43302E] border-[#43302E]/20 hover:border-[#43302E]'
                    }`}
                  >
                    {fee === 0 ? 'Freeship' : formatVnd(fee)}
                  </button>
                ))}
              </div>
            </div>

            {/* Admin Note */}
            <div>
              <label
                htmlFor="admin-note"
                className="block text-xs font-bold text-[#43302E] mb-1.5"
              >
                Ghi chú chủ shop
              </label>
              <textarea
                id="admin-note"
                rows={3}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Ghi chú cọc tiền, đợt hàng về, mã vận đơn..."
                className="w-full px-3 py-2 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] placeholder:text-[#755E5B]/65 focus:outline-none focus:border-[#43302E] resize-none"
              />
            </div>

            {/* Save Button */}
            <button
              type="submit"
              className="w-full h-11 px-4 bg-[#43302E] text-white hover:bg-[#2E201F] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4 text-[#FFF1B5]" />
                  <span>Đã lưu thay đổi!</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isDirty ? 'Lưu cập nhật đơn hàng' : 'Cập nhật đơn hàng'}</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-[#755E5B] leading-relaxed">
              Thay đổi được lưu ngay vào bộ nhớ thử nghiệm trình duyệt. Kiến trúc sẵn sàng đồng bộ 2 chiều với bảng ORDERS & ORDER_ITEMS.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
