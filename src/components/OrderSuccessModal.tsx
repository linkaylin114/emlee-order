import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, Copy, MessageCircle, X } from 'lucide-react';
import type { SiteSettings } from '../types/catalog';
import type { OrderRecord } from '../types/order';
import { ORDER_STATUS_LABELS } from '../types/order';
import {
  copyTextToClipboard,
  formatConfirmedOrderMessage,
  formatDateTimeVi,
  formatVnd,
} from '../utils/format';

interface OrderSuccessModalProps {
  order: OrderRecord | null;
  settings: SiteSettings;
  onClose: () => void;
  onOpenAdminOrder: (orderId: string) => void;
}

export function OrderSuccessModal({
  order,
  settings,
  onClose,
  onOpenAdminOrder,
}: OrderSuccessModalProps) {
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showCopyFallback, setShowCopyFallback] = useState(false);

  const formattedMessage = useMemo(
    () => (order ? formatConfirmedOrderMessage(order, settings.brand_name || 'Emlee Order') : ''),
    [order, settings.brand_name]
  );

  useEffect(() => {
    setCopiedOrder(false);
    setCopiedCode(false);
    setShowCopyFallback(false);
  }, [order?.order_id]);

  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [order, onClose]);

  if (!order) return null;

  const handleCopyFullOrder = async () => {
    const ok = await copyTextToClipboard(formattedMessage);
    if (ok) {
      setShowCopyFallback(false);
      setCopiedOrder(true);
      window.setTimeout(() => setCopiedOrder(false), 2600);
    } else {
      setShowCopyFallback(true);
    }
  };

  const handleCopyOrderCode = async () => {
    const ok = await copyTextToClipboard(order.order_id);
    if (ok) {
      setShowCopyFallback(false);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } else {
      setShowCopyFallback(true);
    }
  };

  const zaloPhoneClean = settings.contact_phone.replace(/\D/g, '');
  const zaloUrl = zaloPhoneClean ? `https://zalo.me/${zaloPhoneClean}` : '';
  const hasFacebook = Boolean(settings.contact_facebook_url);
  const hasZalo = Boolean(zaloUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#4A2511]/55 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-success-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-xl max-h-[92dvh] bg-[#FDF9F0] border-t sm:border border-[#4A2511]/25 rounded-t-[8px] sm:rounded-[6px] overflow-hidden flex flex-col"
      >
        {/* Top Pastel Blue & Cream Stripe Trim */}
        <div className="h-3 w-full emlee-stripes-band shrink-0 border-b border-[#4A2511]/15" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo đặt hàng"
          className="absolute top-5 right-4 z-10 w-9 h-9 inline-flex items-center justify-center bg-[#FFFDF8] text-[#4A2511] border border-[#4A2511]/20 hover:border-[#4A2511] rounded-[4px] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="overflow-y-auto flex-1 p-5 sm:p-7 space-y-5">
          {/* Header */}
          <div className="pr-10">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4A2511] bg-[#F6F0A3] border border-[#4A2511]/20 px-2.5 py-1 rounded-[3px] mb-3">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{ORDER_STATUS_LABELS[order.order_status]}</span>
            </div>

            <h2
              id="order-success-title"
              className="font-script text-[1.65rem] sm:text-[2rem] leading-[1.32] text-[#4A2511] headline-balance"
            >
              Emlee nhận được{' '}
              <span className="highlight-butter px-1">
                đơn rồi nha!
              </span>
            </h2>

            <p className="mt-2 text-sm leading-relaxed text-[#4A2511]/85">
              Đồ ngon đã được ghi vào sổ. Cả nhà nhớ gửi thêm mã đơn cho Emlee để tiện xác nhận nhé!
            </p>
          </div>

          {/* Demo transparency callout */}
          {order.is_demo && (
            <div className="bg-[#C1DBE8]/45 border border-[#43302E]/20 rounded-[4px] px-3.5 py-2.5 text-xs text-[#43302E] flex flex-wrap items-center justify-between gap-2">
              <span>
                Đơn hàng thử nghiệm (Demo) · Chưa gửi thật — Đã xuất hiện trong trang quản trị.
              </span>
              <button
                type="button"
                onClick={() => onOpenAdminOrder(order.order_id)}
                className="font-bold underline underline-offset-2 hover:text-[#2E201F] whitespace-nowrap"
              >
                Xem trong /admin
              </button>
            </div>
          )}

          {/* Order Code Box */}
          <div className="bg-[#FFF1B5]/45 border border-[#43302E]/25 rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="block text-[11px] font-semibold text-[#755E5B]">Mã đơn hàng</span>
              <span className="block text-xl font-extrabold tracking-tight text-[#43302E] price-num mt-0.5">
                {order.order_id}
              </span>
              <span className="block text-[11px] text-[#755E5B] price-num mt-0.5">
                {formatDateTimeVi(order.created_at)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCopyOrderCode}
              className="h-9 px-3 bg-white border border-[#43302E]/30 hover:border-[#43302E] rounded-[4px] text-xs font-semibold text-[#43302E] inline-flex items-center gap-1.5 transition-colors"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Đã copy mã' : 'Copy mã đơn'}</span>
            </button>
          </div>

          {/* Customer Summary */}
          <div className="border border-[#43302E]/15 rounded-[4px] p-3.5 text-xs sm:text-[13px] space-y-1.5 bg-white">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[#755E5B]">Khách hàng</span>
              <span className="font-semibold text-[#43302E] text-right">{order.customer_name}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[#755E5B]">Số điện thoại</span>
              <span className="font-semibold text-[#43302E] price-num">{order.customer_phone}</span>
            </div>
            {order.customer_social && (
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[#755E5B]">Facebook / Zalo</span>
                <span className="font-medium text-[#43302E] text-right truncate">
                  {order.customer_social}
                </span>
              </div>
            )}
            {order.shipping_address && (
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[#755E5B] shrink-0">Địa chỉ</span>
                <span className="font-medium text-[#43302E] text-right">
                  {order.shipping_address}
                </span>
              </div>
            )}
            {order.customer_note && (
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[#755E5B] shrink-0">Ghi chú</span>
                <span className="text-[#43302E] text-right">{order.customer_note}</span>
              </div>
            )}
          </div>

          {/* Ordered Items */}
          <div className="border border-[#43302E]/15 rounded-[4px] overflow-hidden">
            <div className="bg-[#FAF9F7] px-3.5 py-2 border-b border-[#43302E]/12 text-xs font-bold text-[#43302E] flex items-center justify-between">
              <span>Danh sách món đã đặt ({order.total_quantity})</span>
              <span>Thành tiền</span>
            </div>
            <div className="divide-y divide-[#43302E]/10 bg-white">
              {order.items.map((item) => (
                <div
                  key={item.order_item_id}
                  className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#43302E] leading-snug">{item.product_name}</p>
                    <p className="text-xs text-[#755E5B] mt-0.5">
                      {item.variant_name} · SL {item.quantity} × {formatVnd(item.unit_price_vnd)}
                    </p>
                  </div>
                  <span className="font-bold text-[#43302E] price-num shrink-0">
                    {formatVnd(item.line_total_vnd)}
                  </span>
                </div>
              ))}
            </div>
            <div className="bg-[#C1DBE8]/45 px-3.5 py-3 border-t border-[#43302E]/15">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-[#43302E]">Thiệt hại tạm tính</span>
                <span className="text-lg font-extrabold text-[#43302E] price-num">
                  {formatVnd(order.total_vnd)}
                </span>
              </div>
              <p className="text-[11px] text-[#43302E]/80 mt-0.5">
                Chưa tính phí đưa đồ ngon về tận nhà nha!
              </p>
            </div>
          </div>

          {/* Clipboard Fallback Box if Browser Blocks Auto-Copy */}
          {showCopyFallback && (
            <div className="bg-[#FFF1B5]/45 border border-[#43302E]/25 rounded-[4px] p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-[#43302E]">
                  Trình duyệt chặn tự động copy — bạn sao chép nội dung bên dưới nha:
                </span>
                <button
                  type="button"
                  onClick={() => setShowCopyFallback(false)}
                  className="text-xs text-[#755E5B] hover:text-[#43302E] shrink-0 ml-2"
                >
                  Ẩn
                </button>
              </div>
              <textarea
                readOnly
                rows={6}
                value={formattedMessage}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full text-xs leading-relaxed text-[#43302E] bg-white border border-[#43302E]/15 p-2 rounded-[3px] focus:outline-none"
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleCopyFullOrder}
              className="w-full h-11 px-4 bg-[#43302E] text-white hover:bg-[#2E201F] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {copiedOrder ? (
                <>
                  <Check className="w-4 h-4 text-[#FFF1B5]" />
                  <span>Đã copy đơn kèm mã {order.order_id}!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy đơn gửi Emlee</span>
                </>
              )}
            </button>

            {(hasFacebook || hasZalo) && (
              <div
                className={`grid gap-2 ${
                  hasFacebook && hasZalo ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {hasFacebook && (
                  <a
                    href={settings.contact_facebook_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-3 bg-[#C1DBE8] text-[#43302E] border border-[#43302E]/25 hover:border-[#43302E] rounded-[4px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Nhắn Facebook</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </a>
                )}

                {hasZalo && (
                  <a
                    href={zaloUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-3 bg-[#FFF1B5] text-[#43302E] border border-[#43302E]/25 hover:border-[#43302E] rounded-[4px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Nhắn Zalo</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full h-10 px-4 bg-white text-[#43302E] border border-[#43302E]/25 hover:border-[#43302E] rounded-[4px] text-sm font-semibold transition-colors"
            >
              Lượn tiệm thêm chút
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
