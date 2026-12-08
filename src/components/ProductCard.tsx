import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { CatalogProduct } from '../types/catalog';
import { formatPriceRange } from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductCardProps {
  product: CatalogProduct;
  onOpenDetail: (product: CatalogProduct) => void;
  onQuickAdd: (product: CatalogProduct) => void;
}

export function ProductCard({ product, onOpenDetail, onQuickAdd }: ProductCardProps) {
  const [justAdded, setJustAdded] = useState(false);

  const primaryImage = product.images[0];
  const variantCount = product.variants.length;
  const isSingleVariant = variantCount === 1;

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!product.hasStock) {
      onOpenDetail(product);
      return;
    }

    if (isSingleVariant) {
      onQuickAdd(product);
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1200);
    } else {
      onOpenDetail(product);
    }
  };

  return (
    <article className="group flex flex-col bg-[#FFFDF8] border border-[#4A2511]/16 hover:border-[#4A2511] rounded-[5px] overflow-hidden transition-transform transition-colors duration-200 hover:-translate-y-0.5">
      {/* Prominent 1:1 Square Product Image */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        aria-label={`Xem chi tiết ${product.name}`}
        className="relative aspect-square w-full overflow-hidden bg-[#F7F2E8] border-b border-[#4A2511]/12 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#4A2511]"
      >
        <ProductImage
          src={primaryImage?.url}
          alt={primaryImage?.alt_text || product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </button>

      {/* Card Body — Crisp Be Vietnam Pro for fast scannability */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5">
        {/* Clean Unboxed Metadata */}
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#7A5C4B] truncate">
          <span className="font-semibold text-[#4A2511]/85 truncate">{product.brand}</span>
          {product.badge_text && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{product.badge_text}</span>
            </>
          )}
        </div>

        {/* Product Title */}
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="mt-1 text-left focus-visible:outline-2 focus-visible:outline-[#4A2511]"
        >
          <h3 className="text-[13.5px] sm:text-[15px] font-semibold leading-snug text-[#4A2511] group-hover:underline underline-offset-2 line-clamp-2 min-h-[2.6em]">
            {product.name}
          </h3>
        </button>

        {/* Bottom Price + Variant Count + Compact Cocoa Action */}
        <div className="mt-auto pt-3 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[14.5px] sm:text-[16px] font-bold text-[#4A2511] price-num leading-tight truncate">
              {formatPriceRange(product.minPriceVnd, product.maxPriceVnd)}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#7A5C4B] price-num">
              {variantCount} phân loại
            </p>
          </div>

          {isSingleVariant ? (
            <button
              type="button"
              onClick={handleActionClick}
              disabled={!product.hasStock}
              aria-label={`Thêm ${product.name} vào giỏ hàng`}
              title="Thêm nhanh vào giỏ"
              className={`shrink-0 inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[4px] border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A2511] ${
                justAdded
                  ? 'bg-[#F6F0A3] text-[#4A2511] border-[#4A2511]'
                  : 'bg-[#4A2511] text-[#FDF9F0] border-[#4A2511] hover:bg-[#33180A]'
              } disabled:opacity-40`}
            >
              {justAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleActionClick}
              className="shrink-0 inline-flex items-center justify-center h-9 sm:h-10 px-2.5 sm:px-3 text-xs font-semibold text-[#FDF9F0] bg-[#4A2511] hover:bg-[#33180A] rounded-[4px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A2511]"
            >
              Chọn loại
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
