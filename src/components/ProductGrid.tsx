import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState, useSyncExternalStore } from 'react';
import type { CatalogProduct } from '../types/catalog';
import { ProductCard } from './ProductCard';

const gridBreakpoints = [
  { query: '(min-width: 80rem)', columns: 5 },
  { query: '(min-width: 64rem)', columns: 4 },
  { query: '(min-width: 48rem)', columns: 3 },
];

function subscribeToGridChanges(notify: () => void) {
  const queries = gridBreakpoints.map(({ query }) => window.matchMedia(query));
  queries.forEach((query) => query.addEventListener('change', notify));
  return () => queries.forEach((query) => query.removeEventListener('change', notify));
}

function getColumnCount() {
  return gridBreakpoints.find(({ query }) => window.matchMedia(query).matches)?.columns ?? 2;
}

const pageButtonClass = 'inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#902E25]/25 text-[#902E25] hover:bg-[#F5B6C4]/40 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]';

const gridClass = 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

interface ProductGridProps {
  products: CatalogProduct[];
  rowsPerPage?: 1 | 3;
  onOpenDetail: (product: CatalogProduct) => void;
}

export function ProductGrid({ products, rowsPerPage = 3, onOpenDetail }: ProductGridProps) {
  const [firstItem, setFirstItem] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const columns = useSyncExternalStore(subscribeToGridChanges, getColumnCount, () => 2);
  const swipeable = rowsPerPage === 1;
  const pageSize = columns * rowsPerPage;
  const pageCount = Math.ceil(products.length / pageSize);
  const page = Math.min(Math.floor(firstItem / pageSize), pageCount - 1);

  function changePage(nextPage: number) {
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    if (swipeable && gridRef.current) {
      gridRef.current.scrollTo({ left: nextPage * gridRef.current.clientWidth, behavior });
      return;
    }
    setFirstItem(nextPage * pageSize);
    gridRef.current?.scrollIntoView({
      block: 'start',
      behavior,
    });
  }

  return (
    <>
      {swipeable ? (
        <div ref={gridRef} className="no-scrollbar mt-6 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
          onScroll={(event) => {
            const track = event.currentTarget;
            if (track.clientWidth) {
              const visiblePage = Math.max(0, Math.min(pageCount - 1, Math.round(track.scrollLeft / track.clientWidth)));
              setFirstItem(visiblePage * pageSize);
            }
          }}>
          {Array.from({ length: pageCount }, (_, index) => (
            <div key={index} className={`${gridClass} w-full shrink-0 snap-start snap-always`}>
              {products.slice(index * pageSize, (index + 1) * pageSize).map((product) => (
                <ProductCard key={product.product_id} product={product} onOpenDetail={onOpenDetail} />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div ref={gridRef} className={`${gridClass} mt-6 scroll-mt-24`}>
          {products.slice(page * pageSize, (page + 1) * pageSize).map((product) => (
            <ProductCard key={product.product_id} product={product} onOpenDetail={onOpenDetail} />
          ))}
        </div>
      )}
      {pageCount > 1 && (
        <nav aria-label="Phân trang sản phẩm" className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button type="button" className={pageButtonClass} onClick={() => changePage(page - 1)} disabled={page === 0} aria-label="Trang trước">
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <span role="status" className={swipeable ? 'sr-only' : 'px-1 text-sm font-semibold text-[#795149]'}>
            Trang {page + 1} / {pageCount}
          </span>
          <button type="button" className={pageButtonClass} onClick={() => changePage(page + 1)} disabled={page === pageCount - 1} aria-label="Trang sau">
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </nav>
      )}
    </>
  );
}
