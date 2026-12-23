import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Minus, Plus, Send, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem, SiteSettings } from '../types/catalog';
import type { CustomerCheckoutInfo } from '../types/order';
import { copyTextToClipboard, formatDraftOrderMessage, formatVnd } from '../utils/format';
import { ProductImage } from './ProductImage';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  customerNote: string;
  totalItems: number;
  totalPriceVnd: number;
  settings: SiteSettings;
  onClose: () => void;
  onUpdateQuantity: (productId: string, variantId: string, quantity: number) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onClearCart: () => void;
  onNoteChange: (note: string) => void;
  onSubmitOrder: (customer: CustomerCheckoutInfo) => Promise<void>;
}

const CUSTOMER_STORAGE_KEY = 'emlee_order_customer_draft_v1';

interface SavedCustomerFields {
  customerName: string;
  customerPhone: string;
  customerSocial: string;
  shippingAddress: string;
}

function loadSavedCustomer(): SavedCustomerFields {
  if (typeof window === 'undefined') {
    return { customerName: '', customerPhone: '', customerSocial: '', shippingAddress: '' };
  }
  try {
    const raw = window.localStorage.getItem(CUSTOMER_STORAGE_KEY);
    if (!raw) {
      return { customerName: '', customerPhone: '', customerSocial: '', shippingAddress: '' };
    }
    const parsed = JSON.parse(raw);
    return {
      customerName: typeof parsed.customerName === 'string' ? parsed.customerName : '',
      customerPhone: typeof parsed.customerPhone === 'string' ? parsed.customerPhone : '',
      customerSocial: typeof parsed.customerSocial === 'string' ? parsed.customerSocial : '',
      shippingAddress: typeof parsed.shippingAddress === 'string' ? parsed.shippingAddress : '',
    };
  } catch {
    return { customerName: '', customerPhone: '', customerSocial: '', shippingAddress: '' };
  }
}

export function CartDrawer({
  isOpen,
  items,
  customerNote,
  totalItems,
  totalPriceVnd,
  settings,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onNoteChange,
  onSubmitOrder,
}: CartDrawerProps) {
  const [customerFields, setCustomerFields] = useState<SavedCustomerFields>(loadSavedCustomer);
  const [errors, setErrors] = useState<{ customerName?: string; customerPhone?: string }>({});
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [copyFallbackNotice, setCopyFallbackNotice] = useState(false);
  const [showOrderPreview, setShowOrderPreview] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const sendingRef = useRef(false);
  const previousItems = useRef(items);
  const [priceNotice, setPriceNotice] = useState(false);

  useEffect(() => {
    const oldPrices = new Map(previousItems.current.map((item) => [
      JSON.stringify([item.productId, item.variantId]), item.priceVnd,
    ]));
    previousItems.current = items;
    if (!isOpen || !items.length) {
      setPriceNotice(false);
      return;
    }
    if (items.some((item) => {
      const oldPrice = oldPrices.get(JSON.stringify([item.productId, item.variantId]));
      return oldPrice !== undefined && oldPrice !== item.priceVnd;
    })) setPriceNotice(true);
  }, [items, isOpen]);

  const formRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customerFields));
    } catch {
      // Ignore storage quota errors
    }
  }, [customerFields]);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      setCopyFallbackNotice(false);
    }
  }, [isOpen]);

  const formattedDraftText = useMemo(
    () =>
      formatDraftOrderMessage(
        items,
        { ...customerFields, customerNote },
        settings.brand_name || 'Emlee Order'
      ),
    [items, customerFields, customerNote, settings.brand_name]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateField = (field: keyof SavedCustomerFields, value: string) => {
    setCustomerFields((prev) => ({ ...prev, [field]: value }));
    if (field === 'customerName' && errors.customerName) {
      setErrors((prev) => ({ ...prev, customerName: undefined }));
    }
    if (field === 'customerPhone' && errors.customerPhone) {
      setErrors((prev) => ({ ...prev, customerPhone: undefined }));
    }
  };

  const handleCopyDraft = async () => {
    if (items.length === 0) return;
    const ok = await copyTextToClipboard(formattedDraftText);
    if (ok) {
      setCopyFallbackNotice(false);
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 2600);
    } else {
      setCopyFallbackNotice(true);
      setShowOrderPreview(true);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!items.length || sendingRef.current) return;

    const nextErrors: { customerName?: string; customerPhone?: string } = {};
    const trimmedName = customerFields.customerName.trim();
    const cleanedPhone = customerFields.customerPhone.replace(/\s+/g, '').trim();
    const phoneDigits = cleanedPhone.replace(/\D/g, '');

    if (!trimmedName) {
      nextErrors.customerName = 'Vui lòng nhập tên để Emlee tiện xưng hô nha.';
    }
    if (!cleanedPhone) {
      nextErrors.customerPhone = 'Vui lòng nhập số điện thoại để Emlee báo khi hàng về.';
    } else if (!/^[0-9+().-]+$/.test(cleanedPhone) || phoneDigits.length < 9 || phoneDigits.length > 12) {
      nextErrors.customerPhone = 'Số điện thoại cần gồm 9–12 chữ số hợp lệ.';
    }

    if (nextErrors.customerName || nextErrors.customerPhone) {
      setErrors(nextErrors);
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (nextErrors.customerName) {
        window.setTimeout(() => nameInputRef.current?.focus(), 220);
      } else if (nextErrors.customerPhone) {
        window.setTimeout(() => phoneInputRef.current?.focus(), 220);
      }
      return;
    }

    setErrors({});
    sendingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      await onSubmitOrder({
        customerName: trimmedName,
        customerPhone: customerFields.customerPhone.trim(),
        customerSocial: customerFields.customerSocial.trim(),
        shippingAddress: customerFields.shippingAddress.trim(),
        customerNote: customerNote.trim(),
      });
    } catch (error) {
      setSubmitError(error instanceof Error && !(error instanceof SyntaxError) ? error.message : 'Chưa gửi được đơn. Vui lòng thử lại.');
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#902E25]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-[#FAF3E7] border-l border-[#902E25]/20 flex flex-col"
      >
        {/* Top Pastel Blue & Cream Stripe Trim */}
        <div className="h-3 w-full emlee-stripes-band shrink-0 border-b border-[#902E25]/15" />

        {/* Cart Header */}
        <div className="px-5 py-4 border-b border-[#902E25]/15 flex items-center justify-between gap-3 bg-[#FAF3E7]">
          <div>
            <h2
              id="cart-drawer-title"
              className="font-script text-[1.45rem] leading-snug text-[#902E25]"
            >
              Chiếc giỏ{' '}
              <span className="highlight-butter px-1">
                đầy đồ ngon
              </span>
            </h2>
            <p className="text-xs text-[#795149] price-num mt-0.5">
              {totalItems > 0 ? `${totalItems} món đã nằm gọn trong giỏ` : 'Chưa có món nào hết'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng giỏ hàng"
            className="w-10 h-10 inline-flex items-center justify-center bg-[#FFF8ED] text-[#902E25] border border-[#902E25]/20 hover:border-[#902E25] hover:bg-[#F5B6C4]/60 rounded-[4px] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Cart Items + Customer Form */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 bg-[#FAF3E7]">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-14 h-14 bg-[#F8D8E2] border border-[#642D29]/25 rounded-[4px] flex items-center justify-center text-[#642D29] mb-4">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-lg font-extrabold text-[#642D29]">
                Ơ kìa, giỏ còn đói bụng!
              </p>
              <p className="mt-1.5 text-sm text-[#79544D] max-w-xs leading-relaxed">
                Ghé tiệm chọn vài món bánh kẹo, socola cho đầy giỏ rồi gửi đơn cho Emlee nha.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-5 py-2.5 bg-[#642D29] text-white text-sm font-semibold rounded-[4px] hover:bg-[#48201E] transition-colors"
              >
                Lượn tiệm thêm chút
              </button>
            </div>
          ) : (
            <>
              {/* Itemized Cart List */}
              <div className="border border-[#642D29]/18 rounded-[4px] divide-y divide-[#642D29]/12 bg-white">
                {items.map((item) => (
                  <div
                    key={`${item.productId}_${item.variantId}`}
                    className="p-3.5 flex gap-3.5"
                  >
                    <div className="w-20 h-20 shrink-0 bg-[#FAF2E8] border border-[#642D29]/15 rounded-[4px] overflow-hidden">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.productName}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#79544D] truncate">
                            {item.brand}
                          </p>
                          <h3 className="text-sm font-semibold text-[#642D29] leading-snug line-clamp-2">
                            {item.productName}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#79544D]">{item.variantName}</p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.variantId)}
                          aria-label={`Xóa ${item.productName}`}
                          className="w-9 h-9 -mr-1.5 -mt-1 inline-flex items-center justify-center rounded-[4px] text-[#79544D] hover:text-[#642D29] hover:bg-[#F8D8E2]/45 transition-colors shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-[#642D29]/25 rounded-[4px] bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(item.productId, item.variantId, item.quantity - 1)
                            }
                            aria-label="Giảm số lượng"
                            className="w-9 h-9 inline-flex items-center justify-center text-[#642D29] hover:bg-[#F8D8E2]/60 transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-bold text-[#642D29] price-num">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= 99}
                            onClick={() =>
                              onUpdateQuantity(item.productId, item.variantId, item.quantity + 1)
                            }
                            aria-label="Tăng số lượng"
                            className="w-9 h-9 inline-flex items-center justify-center text-[#642D29] hover:bg-[#F8D8E2]/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right">
                          <span className="block text-[11px] text-[#79544D] price-num">
                            Đơn giá: {formatVnd(item.priceVnd)}
                          </span>
                          <span className="block text-sm font-bold text-[#642D29] price-num">
                            {formatVnd(item.priceVnd * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Cart Actions */}
              <div className="flex items-center justify-between gap-3 text-xs -mt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[#642D29] font-semibold hover:underline"
                >
                  Lượn tiệm thêm chút
                </button>
                {confirmClear ? (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmClear(false);
                        onClearCart();
                      }}
                      className="font-bold text-[#B42318] hover:underline"
                    >
                      Xác nhận xóa hết?
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="text-[#79544D] hover:text-[#642D29]"
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-[#79544D] hover:text-[#642D29]"
                  >
                    Xóa hết giỏ
                  </button>
                )}
              </div>

              {/* Customer Checkout Form */}
              <form
                id="emlee-checkout-form"
                onSubmit={handleSubmit}
                noValidate
                className="pt-4 border-t border-[#642D29]/15 space-y-3.5"
              >
                <div ref={formRef}>
                  <h3 className="text-base sm:text-[17px] font-extrabold tracking-[-0.01em] text-[#642D29]">
                    Cho Emlee xin chút{' '}
                    <span className="font-editorial italic font-semibold highlight-blue">
                      thông tin nha!
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-[#79544D]">
                    Chế độ thử nghiệm: đơn gửi sẽ lưu thử vào trang Admin (/admin), chưa gửi thật.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="checkout-name"
                      className="block text-xs font-bold text-[#642D29] mb-1"
                    >
                      Tên khách hàng <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      id="checkout-name"
                      type="text"
                      required
                      value={customerFields.customerName}
                      onChange={(e) => updateField('customerName', e.target.value)}
                      placeholder="VD: Minh Anh"
                      className={`w-full h-10 px-3 bg-white border rounded-[4px] text-sm text-[#642D29] placeholder:text-[#79544D]/65 focus:outline-none ${
                        errors.customerName
                          ? 'border-[#B42318] focus:border-[#B42318]'
                          : 'border-[#642D29]/25 focus:border-[#642D29]'
                      }`}
                    />
                    {errors.customerName && (
                      <p className="mt-1 text-[11px] font-medium text-[#B42318]">
                        {errors.customerName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="block text-xs font-bold text-[#642D29] mb-1"
                    >
                      Số điện thoại <span className="text-[#B42318]">*</span>
                    </label>
                    <input
                      ref={phoneInputRef}
                      id="checkout-phone"
                      type="tel"
                      required
                      value={customerFields.customerPhone}
                      onChange={(e) => updateField('customerPhone', e.target.value)}
                      placeholder="VD: 0924627264"
                      className={`w-full h-10 px-3 bg-white border rounded-[4px] text-sm text-[#642D29] placeholder:text-[#79544D]/65 focus:outline-none price-num ${
                        errors.customerPhone
                          ? 'border-[#B42318] focus:border-[#B42318]'
                          : 'border-[#642D29]/25 focus:border-[#642D29]'
                      }`}
                    />
                    {errors.customerPhone && (
                      <p className="mt-1 text-[11px] font-medium text-[#B42318]">
                        {errors.customerPhone}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-social"
                    className="block text-xs font-bold text-[#642D29] mb-1"
                  >
                    Facebook / Zalo <span className="font-normal text-[#79544D]">(không bắt buộc)</span>
                  </label>
                  <input
                    id="checkout-social"
                    type="text"
                    value={customerFields.customerSocial}
                    onChange={(e) => updateField('customerSocial', e.target.value)}
                    placeholder="Link hoặc tên Facebook / Zalo để Emlee nhắn nhanh"
                    className="w-full h-10 px-3 bg-white border border-[#642D29]/25 rounded-[4px] text-sm text-[#642D29] placeholder:text-[#79544D]/65 focus:outline-none focus:border-[#642D29]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-address"
                    className="block text-xs font-bold text-[#642D29] mb-1"
                  >
                    Địa chỉ nhận hàng <span className="font-normal text-[#79544D]">(không bắt buộc)</span>
                  </label>
                  <input
                    id="checkout-address"
                    type="text"
                    value={customerFields.shippingAddress}
                    onChange={(e) => updateField('shippingAddress', e.target.value)}
                    placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
                    className="w-full h-10 px-3 bg-white border border-[#642D29]/25 rounded-[4px] text-sm text-[#642D29] placeholder:text-[#79544D]/65 focus:outline-none focus:border-[#642D29]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cart-note"
                    className="block text-xs font-bold text-[#642D29] mb-1"
                  >
                    Ghi chú
                  </label>
                  <textarea
                    id="cart-note"
                    rows={2}
                    value={customerNote}
                    onChange={(e) => onNoteChange(e.target.value)}
                    placeholder="Ví dụ: Giao giờ hành chính, gói kỹ làm quà Tết..."
                    className="w-full px-3 py-2 bg-white border border-[#642D29]/25 rounded-[4px] text-sm text-[#642D29] placeholder:text-[#79544D]/65 focus:outline-none focus:border-[#642D29] resize-none"
                  />
                </div>
              </form>

              {/* Expandable Draft Order Text Preview */}
              {showOrderPreview && (
                <div className="bg-[#F8D8E2]/35 border border-[#642D29]/25 rounded-[4px] p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-[#642D29]">
                      Nội dung đơn nháp (chưa gửi hệ thống)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowOrderPreview(false);
                        setCopyFallbackNotice(false);
                      }}
                      className="text-xs text-[#79544D] hover:text-[#642D29]"
                    >
                      Ẩn
                    </button>
                  </div>
                  {copyFallbackNotice && (
                    <p className="mb-2 text-[11px] font-medium text-[#B42318]">
                      Trình duyệt chưa cho tự động sao chép — bạn chạm vào khung bên dưới để chọn và copy thủ công nha.
                    </p>
                  )}
                  <textarea
                    readOnly
                    rows={7}
                    value={formattedDraftText}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full text-xs leading-relaxed text-[#642D29] bg-white border border-[#642D29]/15 p-2 rounded-[3px] focus:outline-none"
                  />
                </div>
              )}

              <div className="text-xs">
                <button
                  type="button"
                  onClick={() => setShowOrderPreview((prev) => !prev)}
                  className="text-[#642D29] font-medium underline underline-offset-2 hover:text-[#48201E]"
                >
                  {showOrderPreview ? 'Ẩn xem trước đơn nháp' : 'Xem trước nội dung copy đơn nháp'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Pastel Blue Summary & Actions Panel */}
        {items.length > 0 && (
          <div className="border-t border-[#902E25]/20 bg-[#B5D1EE] px-5 py-4 space-y-3 shrink-0">
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-bold text-[#902E25]">Thiệt hại tạm tính</span>
                <span className="text-xl font-extrabold text-[#902E25] price-num bg-[#F5B6C4] px-2 py-0.5 rounded-[3px]">
                  {formatVnd(totalPriceVnd)}
                </span>
              </div>
              <p className="text-xs text-[#902E25]/85">
                Chưa tính phí đưa đồ ngon về tận nhà nha!
              </p>
              {(errors.customerName || errors.customerPhone) && (
                <p className="text-xs font-semibold text-[#B42318]">
                  Vui lòng hoàn thiện Tên và Số điện thoại ở form phía trên để gửi đơn.
                </p>
              )}
            </div>

            {priceNotice && !submitError && <p role="status" className="text-xs font-semibold text-[#902E25]">Giỏ hàng đã cập nhật giá mới. Bạn xem lại tổng tiền trước khi gửi đơn nha.</p>}
            {submitError && <p role="alert" className="text-xs font-semibold text-[#B42318]">{submitError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="submit"
                disabled={submitting}
                form="emlee-checkout-form"
                className="h-11 px-4 bg-[#902E25] text-[#FAF3E7] hover:bg-[#57201E] rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Đang gửi đơn…' : 'Gửi đơn cho Emlee'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyDraft}
                className="h-11 px-4 bg-[#FFF8ED] text-[#902E25] border border-[#902E25]/30 hover:border-[#902E25] hover:bg-[#F5B6C4]/70 rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]"
              >
                {copiedDraft ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    <span>Đã copy đơn nháp!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copy đơn gửi Emlee</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-center text-[#642D29]/80 leading-snug">
              Đơn được gửi khi bấm “Gửi đơn cho Emlee”. Bạn cũng có thể sao chép đơn nháp để lưu.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
