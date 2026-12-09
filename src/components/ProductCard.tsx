import type { CatalogProduct } from '../types/catalog';
import { formatPriceRange } from '../utils/format';
import { ProductImage } from './ProductImage';

interface ProductCardProps {
  product: CatalogProduct;
  onOpenDetail: (product: CatalogProduct) => void;
}

export function ProductCard({ product, onOpenDetail }: ProductCardProps) {
  const primaryImage = product.images[0];
  const variantCount = product.variants.length;

  return (
    <article className="group flex flex-col bg-[#FCFAF4] border border-[#493A35]/16 hover:border-[#CE8295] rounded-[5px] overflow-hidden transition-transform transition-colors duration-200 hover:-translate-y-0.5">
      {/* Prominent 1:1 Square Product Image */}
      <button
        type="button"
        onClick={() => onOpenDetail(product)}
        aria-label={`Xem chi tiết ${product.name}`}
        className="relative aspect-square w-full overflow-hidden bg-[#F5E7D7] border-b border-[#493A35]/14 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#902E25]"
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
        <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#6F5C55] truncate">
          <span className="font-semibold text-[#493A35] truncate">{product.brand}</span>
          {product.badge_text && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate rounded bg-[#F8DCE4] px-1 text-[#79354A]">{product.badge_text}</span>
            </>
          )}
        </div>

        {/* Product Title */}
        <button
          type="button"
          onClick={() => onOpenDetail(product)}
          className="mt-1 text-left focus-visible:outline-2 focus-visible:outline-[#902E25]"
        >
          <h3 className="text-[13.5px] sm:text-[15px] font-semibold leading-snug text-[#2D211E] group-hover:underline underline-offset-2 line-clamp-2 min-h-[2.6em]">
            {product.name}
          </h3>
        </button>

        {/* Bottom Price + Variant Count + Compact Cocoa Action */}
        <div className="mt-auto pt-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[14.5px] sm:text-[16px] font-bold text-[#A6251C] price-num leading-tight">
              {formatPriceRange(product.minPriceVnd, product.maxPriceVnd)}
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-[#6F5C55] price-num">
              {variantCount} phân loại
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            className="w-full shrink-0 inline-flex items-center justify-center h-9 sm:w-auto sm:h-10 px-2.5 sm:px-3 text-xs font-semibold text-[#2D211E] bg-[#F5E6C8] border border-[#DFB984] hover:bg-[#F4CBD6] hover:border-[#CE8295] rounded-[4px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]"
          >
            Chọn loại
          </button>
        </div>
      </div>
    </article>
  );
}
