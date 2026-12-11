import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CatalogProduct } from '../types/catalog';
import { ProductCard } from './ProductCard';
import { ScrapbookHeading } from './ScrapbookMotifs';

const MAX_PICKS = 12;

interface EmleePicksProps {
  products: CatalogProduct[];
  onOpenDetail: (product: CatalogProduct) => void;
}

/** Products the shop marked "Emlee's Pick" in Admin, in-stock first. */
export function selectEmleePicks(products: CatalogProduct[]) {
  return products
    .filter((product) => product.is_featured)
    .sort((a, b) => Number(b.hasStock) - Number(a.hasStock) || a.sort_order - b.sort_order)
    .slice(0, MAX_PICKS);
}

const arrowClass =
  'hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-[4px] border border-[#902E25]/25 bg-[#FAF3E7] text-[#902E25] hover:border-[#902E25] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]';

export function EmleePicks({ products, onOpenDetail }: EmleePicksProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  if (products.length === 0) return null;

  function scrollRow(direction: 1 | -1) {
    const row = rowRef.current;
    if (!row) return;
    row.scrollBy({
      left: direction * row.clientWidth * 0.9,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <section id="emlee-picks" aria-labelledby="emlee-picks-title" className="scroll-mt-20 bg-[#F5E6C8]/60 border-y border-[#902E25]/12 py-9 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-3 mb-5 sm:mb-6">
          <div>
            <p className="text-xs font-semibold text-[#902E25]/75">Mới ghé tiệm? Bắt đầu từ đây nhé</p>
            <ScrapbookHeading as="h2" size="lg" showAsterisk="right" className="mt-1">
              <span id="emlee-picks-title">Emlee&rsquo;s Pick</span>
            </ScrapbookHeading>
            <p className="mt-2 text-sm sm:text-[15px] text-[#795149]">
              Những món được hỏi nhiều, dễ ăn, dễ chọn mà Emlee tin bạn sẽ mê.
            </p>
          </div>
          {products.length > 2 && (
            <div className="flex shrink-0 gap-2">
              <button type="button" className={arrowClass} onClick={() => scrollRow(-1)} aria-label="Xem món trước">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button type="button" className={arrowClass} onClick={() => scrollRow(1)} aria-label="Xem món tiếp theo">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div
          ref={rowRef}
          className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-3 sm:gap-5 overflow-x-auto scroll-px-4 sm:scroll-px-0 snap-x snap-mandatory no-scrollbar pb-1"
        >
          {products.map((product) => (
            <div
              key={product.product_id}
              className="snap-start shrink-0 min-w-0 flex flex-col [&>article]:flex-1 w-[44%] sm:w-[30%] md:w-[23%] lg:w-[calc((100%-4*1.25rem)/5)]"
            >
              <ProductCard product={product} onOpenDetail={onOpenDetail} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
