import productDescriptions from '../data/productDescriptions.json';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { CatalogProduct, VariantRow } from '../types/catalog';
import { formatVnd } from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductDetailModalProps {
  product: CatalogProduct | null;
  onClose: () => void;
  onAddToCart: (product: CatalogProduct, variant: VariantRow, quantity: number) => void;
}

export function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!product) return;
    setSelectedVariantId(product.defaultVariant.variant_id);
    setQuantity(1);
    setActiveImageIndex(Math.max(0, product.images.findIndex((image) => image.image_id === product.defaultVariant.image_id)));
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const total = product.images.length;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (total > 1 && e.key === 'ArrowLeft') {
        setActiveImageIndex((prev) => (prev === 0 ? total - 1 : prev - 1));
      } else if (total > 1 && e.key === 'ArrowRight') {
        setActiveImageIndex((prev) => (prev === total - 1 ? 0 : prev + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [product, onClose]);

  if (!product) return null;

  const selectedVariant =
    product.variants.find((v) => v.variant_id === selectedVariantId) || product.defaultVariant;

  const images = product.images.length > 0 ? product.images : [];
  const totalImages = images.length;

  const handleSelectVariant = (variant: VariantRow) => {
    setSelectedVariantId(variant.variant_id);
    setActiveImageIndex(Math.max(0, images.findIndex((image) => image.image_id === variant.image_id)));
  };

  const handlePrevImage = () => {
    if (totalImages <= 1) return;
    setActiveImageIndex((prev) => (prev === 0 ? totalImages - 1 : prev - 1));
  };

  const handleNextImage = () => {
    if (totalImages <= 1) return;
    setActiveImageIndex((prev) => (prev === totalImages - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || totalImages <= 1) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) > 40) {
      if (deltaX < 0) handleNextImage();
      else handlePrevImage();
    }
  };

  const lineTotalVnd = selectedVariant.price_vnd * quantity;

  const handleAdd = () => {
    if (!selectedVariant.in_stock) return;
    onAddToCart(product, selectedVariant, quantity);
    onClose();
  };

  const reviewed = (productDescriptions as Record<string, { previous: string; detail: string }>)[product.product_id];
  const description = reviewed && reviewed.previous === product.description
    ? reviewed.detail
    : product.description?.trim();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#902E25]/50 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-4xl max-h-[92dvh] bg-[#FAF3E7] border-t sm:border border-[#902E25]/25 rounded-t-[8px] sm:rounded-[6px] overflow-hidden flex flex-col"
      >
        {/* Top Blue & Cream Stripe Accent */}
        <div className="h-3 w-full emlee-stripes-band shrink-0 border-b border-[#902E25]/15" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết sản phẩm"
          className="absolute top-5 right-4 z-20 inline-flex items-center justify-center w-10 h-10 bg-[#FFF8ED] text-[#902E25] border border-[#902E25]/25 hover:border-[#902E25] hover:bg-[#F5B6C4]/60 rounded-[4px] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left: Swipeable Image Album */}
            <div className="md:col-span-6 bg-[#FAF3E7] md:border-r border-b md:border-b-0 border-[#902E25]/15 p-4 sm:p-6 flex flex-col">
              <div
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
                className="relative aspect-square w-full bg-[#F5E7D7] border border-[#902E25]/15 rounded-[4px] overflow-hidden select-none touch-pan-y"
              >
                <ProductImage
                  src={images[activeImageIndex]?.url}
                  alt={images[activeImageIndex]?.alt_text || product.name}
                  loading="eager"
                  className="w-full h-full object-cover"
                />

                {totalImages > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrevImage}
                      aria-label="Ảnh trước"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 bg-white/95 text-[#642D29] border border-[#642D29]/25 hover:border-[#642D29] rounded-[4px] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextImage}
                      aria-label="Ảnh tiếp theo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 bg-white/95 text-[#642D29] border border-[#642D29]/25 hover:border-[#642D29] rounded-[4px] inline-flex items-center justify-center transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <div className="absolute bottom-2.5 right-2.5 bg-[#F8DCE4] border border-[#CE8295]/55 px-2 py-0.5 text-[11px] font-bold text-[#642D29] price-num rounded-[3px]">
                      {activeImageIndex + 1} / {totalImages}
                    </div>
                  </>
                )}
              </div>

              {/* Thumbnail Strip */}
              {totalImages > 1 && (
                <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {images.map((img, idx) => (
                    <button
                      key={img.image_id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      aria-label={`Xem ảnh ${idx + 1}`}
                      className={`w-14 h-14 shrink-0 border rounded-[4px] overflow-hidden transition-colors ${
                        idx === activeImageIndex
                          ? 'border-[#642D29] ring-1 ring-[#642D29]'
                          : 'border-[#642D29]/20 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <ProductImage
                        src={img.url}
                        alt={img.alt_text}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {totalImages > 1 && (
                <p className="mt-2 text-[11px] text-[#79544D] md:hidden">
                  Vuốt trái hoặc phải để xem thêm hình ảnh
                </p>
              )}
            </div>

            {/* Right: Contiguous Purchase Module */}
            <div className="md:col-span-6 p-5 sm:p-7 flex flex-col bg-[#FCFAF4]">
              {/* Unboxed Metadata */}
              <div className="text-xs text-[#795149] flex flex-wrap items-center gap-1.5 pr-10">
                <span className="font-bold text-[#493A35]">{product.brand}</span>
                {product.category && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.category.name}</span>
                  </>
                )}
                {product.origin && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.origin}</span>
                  </>
                )}
              </div>

              <h2
                id="pdp-title"
                className="mt-2 text-xl sm:text-2xl font-extrabold tracking-[-0.02em] leading-snug text-[#2D211E] headline-balance"
              >
                {product.name}
              </h2>

              {/* Dynamic Variant Price (Clean Be Vietnam Pro tabular-nums) */}
              <div className="mt-3 flex items-baseline gap-2.5">
                <span className="text-2xl font-extrabold text-[#A6251C] price-num">
                  {formatVnd(selectedVariant.price_vnd)}
                </span>
                {selectedVariant.compare_at_price_vnd &&
                  selectedVariant.compare_at_price_vnd > selectedVariant.price_vnd && (
                    <span className="text-sm text-[#795149] line-through price-num">
                      {formatVnd(selectedVariant.compare_at_price_vnd)}
                    </span>
                  )}
              </div>

              {selectedVariant.weight_or_pack && (
                <p className="mt-1.5 text-xs text-[#79544D]">
                  Quy cách: {selectedVariant.weight_or_pack} · Mã: {selectedVariant.sku}
                </p>
              )}

              {/* Variant Selector */}
              <div className="mt-5">
                <span className="block text-xs font-bold text-[#2D211E] mb-2">
                  Chọn phân loại / hương vị ({product.variants.length})
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {product.variants.map((variant) => {
                    const isSelected = variant.variant_id === selectedVariant.variant_id;
                    return (
                      <button
                        key={variant.variant_id}
                        type="button"
                        onClick={() => handleSelectVariant(variant)}
                        className={`w-full text-left px-3.5 py-2.5 border rounded-[4px] transition-colors flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-[#E1EBF7] text-[#2D211E] border-[#7DA9DC] ring-1 ring-[#7DA9DC]'
                            : variant.in_stock
                              ? 'bg-white text-[#2D211E] border-[#493A35]/20 hover:border-[#7DA9DC] hover:bg-[#E1EBF7]/45'
                              : 'bg-white text-[#79544D] border-[#642D29]/15 opacity-70'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-sm font-medium leading-snug">
                            {variant.variant_name}
                          </span>
                          {!variant.in_stock && (
                            <span
                              className={`text-[11px] ${
                                isSelected ? 'text-[#493A35]' : 'text-[#79544D]'
                              }`}
                            >
                              Tạm hết hàng đợt này
                            </span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 text-sm font-bold price-num ${
                            isSelected ? 'text-[#A6251C]' : 'text-[#493A35]'
                          }`}
                        >
                          {formatVnd(variant.price_vnd)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Stepper + Add to Cart CTA */}
              <div className="mt-5 pt-4 border-t border-[#642D29]/15 flex items-stretch gap-3">
                <div
                  aria-label="Chọn số lượng"
                  className="inline-flex items-center bg-white border border-[#642D29]/30 rounded-[4px] shrink-0"
                >
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Giảm số lượng"
                    className="w-11 h-12 inline-flex items-center justify-center text-[#642D29] hover:bg-[#F8D8E2]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center text-sm font-bold text-[#642D29] price-num">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= 99}
                    onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                    aria-label="Tăng số lượng"
                    className="w-11 h-12 inline-flex items-center justify-center text-[#642D29] hover:bg-[#F8D8E2]/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={!selectedVariant.in_stock}
                  className="flex-1 h-12 px-4 bg-[#902E25] text-[#FAF3E7] hover:bg-[#57201E] disabled:bg-[#902E25]/40 rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  {selectedVariant.in_stock ? (
                    <span className="price-num">Thêm vào giỏ · {formatVnd(lineTotalVnd)}</span>
                  ) : (
                    <span>Tạm hết hàng</span>
                  )}
                </button>
              </div>

              {/* Product Story & Specs */}
              <div className="mt-6 pt-5 border-t border-[#902E25]/15 space-y-3 text-sm text-[#493A35] leading-relaxed">
                {description && <p className="whitespace-pre-line">{description}</p>}
                {product.shelf_life && (
                  <dl className="pt-2 text-xs">
                    <div className="bg-[#ECF1F8] border border-[#7DA9DC]/50 p-2.5 rounded-[4px]">
                      <dt className="text-[#795149]">Hạn sử dụng</dt>
                      <dd className="mt-0.5 font-semibold text-[#2D211E]">{product.shelf_life}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
