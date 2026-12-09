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

const pageButtonClass = 'rounded-md border border-[#902E25]/25 px-3 py-2 text-sm font-semibold text-[#902E25] hover:bg-[#F5B6C4]/40 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]';

interface ProductGridProps {
  products: CatalogProduct[];
  onOpenDetail: (product: CatalogProduct) => void;
}

export function ProductGrid({ products, onOpenDetail }: ProductGridProps) {
  const [firstItem, setFirstItem] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const columns = useSyncExternalStore(subscribeToGridChanges, getColumnCount, () => 2);
  const pageSize = columns * 3;
  const pageCount = Math.ceil(products.length / pageSize);
  const page = Math.min(Math.floor(firstItem / pageSize), pageCount - 1);

  function changePage(nextPage: number) {
    setFirstItem(nextPage * pageSize);
    gridRef.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <>
      <div ref={gridRef} className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 scroll-mt-24">
        {products.slice(page * pageSize, (page + 1) * pageSize).map((product) => (
          <ProductCard key={product.product_id} product={product} onOpenDetail={onOpenDetail} />
        ))}
      </div>
      {pageCount > 1 && (
        <nav aria-label="Phân trang sản phẩm" className="mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button type="button" className={pageButtonClass} onClick={() => changePage(page - 1)} disabled={page === 0}>
            Trang trước
          </button>
          <span role="status" className="px-1 text-sm font-semibold text-[#795149]">
            Trang {page + 1} / {pageCount}
          </span>
          <button type="button" className={pageButtonClass} onClick={() => changePage(page + 1)} disabled={page === pageCount - 1}>
            Trang sau
          </button>
        </nav>
      )}
    </>
  );
}
