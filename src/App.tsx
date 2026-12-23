import { productCategoryIds } from './utils/productCategories';
import { orderPicks } from './utils/picksOrder';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import type { CatalogPayload, CatalogProduct, SortOption } from './types/catalog';
import type { CustomerCheckoutInfo, OrderRecord } from './types/order';
import { getDemoCatalogPayload } from './data/demoCatalog';
import { normalizeVietnamese } from './utils/format';
import { useCart } from './hooks/useCart';
import { CartPriceChangedError, submitOrder } from './hooks/useOrders';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { CatalogToolbar } from './components/CatalogToolbar';
import { ProductGrid } from './components/ProductGrid';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { OrderSuccessModal } from './components/OrderSuccessModal';
import { MobileCartBar } from './components/MobileCartBar';
import { Footer } from './components/Footer';
import { ScrapbookHeading } from './components/ScrapbookMotifs';
import { AdminWorkspace } from './components/admin/AdminWorkspace';

const AdminAccess = lazy(() => import('./components/admin/AdminAccess').then(({ AdminAccess }) => ({ default: AdminAccess })));
const adminLoading = <p role="status" className="p-6 text-sm">Đang mở trang quản trị…</p>;

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export default function App() {
  // Lightweight History API routing for Storefront (/) and Admin Dashboard (/admin)
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const navigate = useCallback((to: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setPathname(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const catalogRequest = useRef(0);
  const pendingOrder = useRef<{ key: string; id: string } | null>(null);

  // Storefront catalog state
  const [catalog, setCatalog] = useState<CatalogPayload>(() => {
    const initial = getDemoCatalogPayload();
    return { ...initial, products: [], categories: [], collections: [], meta: { ...initial.meta, isDemoData: false } };
  });
  const [catalogSyncStatus, setCatalogSyncStatus] = useState<'idle' | 'loading' | 'error'>('loading');

  // Catalog filter & sort states
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [activeBrand, setActiveBrand] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('default');

  // UI overlays
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderRecord | null>(null);

  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const {
    items,
    customerNote,
    setCustomerNote,
    addItem,
    updateQuantity,
    updatePrices,
    removeItem,
    clearCart,
    totalItems,
    totalPriceVnd,
    toastMessage,
    dismissToast,
  } = useCart();

  // Centralized body scroll lock for all storefront modals/drawers (avoids Cart -> Success race)
  const hasOpenOverlay = !isAdminPath(pathname) && Boolean(selectedProduct || isCartOpen || submittedOrder);
  useEffect(() => {
    if (!hasOpenOverlay) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenOverlay]);

  // Sync catalog with Node.js backend (prepared for Google Sheets in Phase 2)
  const fetchCatalog = useCallback(async (signal?: AbortSignal, background = false) => {
    const sequence = ++catalogRequest.current;
    if (!background) setCatalogSyncStatus('loading');
    try {
      const res = await fetch('/api/catalog', { signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as CatalogPayload | null;
      if (!data || !Array.isArray(data.products)) throw new Error('Invalid catalog');
      if (signal?.aborted || sequence !== catalogRequest.current) return;
      setCatalog(data);
      updatePrices(data.products.flatMap((product) => product.variants.map((variant) => ({
        productId: product.product_id, variantId: variant.variant_id, priceVnd: variant.price_vnd,
      }))));
      setCatalogSyncStatus('idle');
    } catch {
      if (signal?.aborted || sequence !== catalogRequest.current) return;
      setCatalogSyncStatus((current) => background && current === 'idle' ? current : 'error');
    }
  }, [updatePrices]);

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(controller.signal);
    return () => controller.abort();
  }, [fetchCatalog]);

  useEffect(() => {
    if (!isCartOpen) return;
    const refresh = () => void fetchCatalog(undefined, true);
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [isCartOpen, fetchCatalog]);

  const availableBrands = useMemo(() => {
    const unique = new Set<string>();
    for (const product of catalog.products) {
      if (product.brand) unique.add(product.brand);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [catalog.products]);

  const emleePicks = orderPicks(catalog.products.filter((product) => product.is_active && product.is_featured),
    catalog.picksOrder, (product) => product.product_id);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeVietnamese(searchQuery);

    const matched = catalog.products.filter((product) => {
      if (activeCategoryId !== 'all' && !productCategoryIds(product).includes(activeCategoryId)) {
        return false;
      }
      if (activeBrand !== 'all' && product.brand !== activeBrand) {
        return false;
      }
      if (normalizedQuery) {
        const searchable = normalizeVietnamese(
          [
            product.name,
            product.brand,
            product.short_description,
            product.origin,
            ...catalog.categories.filter(({ category_id }) => productCategoryIds(product).includes(category_id)).map(({ name }) => name),
            ...product.variants.map((v) => v.variant_name),
          ].join(' ')
        );
        if (!searchable.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...matched];
    switch (sortBy) {
      case 'price_asc':
        sorted.sort((a, b) => a.minPriceVnd - b.minPriceVnd);
        break;
      case 'price_desc':
        sorted.sort((a, b) => b.minPriceVnd - a.minPriceVnd);
        break;
      case 'newest':
        sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
        break;
      default:
        sorted.sort((a, b) => a.sort_order - b.sort_order);
        break;
    }

    return sorted;
  }, [catalog.products, catalog.categories, activeCategoryId, activeBrand, searchQuery, sortBy]);

  const handleScrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFocusSearch = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 280);
  };

  const handleResetFilters = () => {
    setActiveCategoryId('all');
    setActiveBrand('all');
    setSearchQuery('');
    setSortBy('default');
  };

  const handleSubmitOrder = async (customer: CustomerCheckoutInfo) => {
    if (!items.length) throw new Error('Giỏ hàng đang trống.');
    const key = JSON.stringify({
      items: items.map(({ productId, variantId, quantity }) => ({ productId, variantId, quantity })),
      customer,
    });
    if (pendingOrder.current?.key !== key) pendingOrder.current = { key, id: crypto.randomUUID() };
    let created: OrderRecord;
    try {
      created = await submitOrder(items, customer, pendingOrder.current.id);
    } catch (error) {
      if (error instanceof CartPriceChangedError) {
        catalogRequest.current++;
        updatePrices(error.updates);
        void fetchCatalog(undefined, true);
      }
      throw error;
    }
    pendingOrder.current = null;
    clearCart({ silent: true });
    setIsCartOpen(false);
    setSubmittedOrder(created);
  };

  const handleOpenAdmin = (orderId?: string) => {
    setSubmittedOrder(null);
    setIsCartOpen(false);
    navigate(orderId ? `/admin/orders/${encodeURIComponent(orderId)}` : '/admin');
  };

  if (isAdminPath(pathname)) {
    return (
      <Suspense fallback={adminLoading}>
        <AdminAccess>{(admin) => (
          <AdminWorkspace admin={admin} pathname={pathname} navigate={navigate} />
        )}</AdminAccess>
      </Suspense>
    );
  }


  return (
    <div
      className={`min-h-screen bg-[#FAF3E7] text-[#902E25] flex flex-col ${
        totalItems > 0 ? 'pb-16 md:pb-0' : ''
      }`}
    >
      {/* Announcement Bar (Pastel Blue) + Sticky Warm Cream Header */}
      <Header
        announcementText={catalog.settings.order_batch_note}
        cartCount={totalItems}
        showPicks={emleePicks.length > 0}
        onOpenCart={() => setIsCartOpen(true)}
        onFocusSearch={handleFocusSearch}
      />

      {/* Main Content */}
      <main className="flex-1">
        {/* Centered Scrapbook Cover Hero with Candy Stickers & Pinned Mini Stamps */}
        <HeroBanner
          settings={catalog.settings}
          collageProducts={emleePicks.slice(0, 3)}
          onExploreCatalog={handleScrollToCatalog}
          onOpenProduct={setSelectedProduct}
        />

        {emleePicks.length > 0 && (
          <section id="emlee-picks" aria-labelledby="emlee-picks-heading"
            className="scroll-mt-20 border-b border-[#902E25]/15 bg-[#f9e6e8] py-9 sm:py-11">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div id="emlee-picks-heading">
                <ScrapbookHeading as="h2" size="xl" showAsterisk="right">Emlee’s Picks</ScrapbookHeading>
              </div>
              <p className="mt-2 text-sm text-[#795149]">Nếu chưa biết chọn gì, thử mấy món này nha!</p>
              <ProductGrid products={emleePicks} rowsPerPage={1} onOpenDetail={setSelectedProduct} />
            </div>
          </section>
        )}

        {/* Warm Cream Paper Product Catalog Section */}
        <section
          id="catalog"
          ref={catalogSectionRef}
          className="scroll-mt-20 bg-[#FAF3E7] py-10 sm:py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Scrapbook Cursor-Bracket Catalog Heading */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
              <div>
                <ScrapbookHeading as="h2" size="xl" showAsterisk="right">
                  Món ngon không thể bỏ qua
                </ScrapbookHeading>
                <p className="mt-2 text-sm sm:text-[15px] text-[#795149]">
                  Hôm nay cả nhà thèm món gì ta?
                </p>
              </div>

              {catalog.meta.isDemoData && (
                <p className="text-xs text-[#795149]">
                  Bản xem trước dữ liệu mẫu · Đơn vị VNĐ
                </p>
              )}
            </div>

            {/* Non-intrusive Sync Error Banner with Retry (keeps demo catalog usable) */}
            {catalogSyncStatus === 'error' && (
              <div
                role="alert"
                className="mb-4 px-4 py-2.5 bg-[#F5B6C4]/65 border border-[#902E25]/20 rounded-[4px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#902E25]"
              >
                <span>
                  Chưa tải được danh mục từ máy chủ. Bạn thử tải lại nhé.
                </span>
                <button
                  type="button"
                  onClick={() => fetchCatalog()}
                  className="inline-flex items-center gap-1.5 font-bold underline underline-offset-2 hover:text-[#57201E]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử tải lại</span>
                </button>
              </div>
            )}

            {/* Category Bar, Search, Brand Filter & Sort */}
            <CatalogToolbar
              categories={catalog.categories}
              brands={availableBrands}
              activeCategoryId={activeCategoryId}
              activeBrand={activeBrand}
              searchQuery={searchQuery}
              sortBy={sortBy}
              totalResults={filteredProducts.length}
              searchInputRef={searchInputRef}
              onSelectCategory={setActiveCategoryId}
              onSelectBrand={setActiveBrand}
              onSearchChange={setSearchQuery}
              onSortChange={setSortBy}
              onResetFilters={handleResetFilters}
            />

            {/* Product Grid: 2 mobile · 3 tablet · 4–5 desktop */}
            {catalog.products.length === 0 && catalogSyncStatus === 'loading' ? (
              <p role="status" className="my-10 text-center text-sm text-[#795149]">Đang tải sản phẩm…</p>
            ) : catalog.products.length === 0 ? (
              <div className="mt-8 bg-[#FFF8ED] border border-[#902E25]/20 rounded-[5px] px-6 py-12 text-center">
                <p className="text-xl font-extrabold text-[#902E25]">
                  Kệ hàng đang được cập nhật món mới!
                </p>
                <p className="mt-2 text-sm text-[#795149] max-w-md mx-auto">
                  Hiện chưa có sản phẩm nào hiển thị. Bạn thử tải lại danh mục sau vài giây nhé.
                </p>
                <button
                  type="button"
                  onClick={() => fetchCatalog()}
                  disabled={catalogSyncStatus === 'loading'}
                  className="mt-5 px-5 py-2.5 bg-[#902E25] text-[#FAF3E7] text-sm font-semibold rounded-[4px] hover:bg-[#57201E] disabled:opacity-60 inline-flex items-center gap-2 transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${catalogSyncStatus === 'loading' ? 'animate-spin' : ''}`} />
                  <span>{catalogSyncStatus === 'loading' ? 'Đang tải...' : 'Tải lại danh mục'}</span>
                </button>
              </div>
            ) : filteredProducts.length > 0 ? (
              <ProductGrid
                key={JSON.stringify([activeCategoryId, activeBrand, searchQuery, sortBy])}
                products={filteredProducts}
                onOpenDetail={setSelectedProduct}
              />
            ) : (
              <div className="mt-8 bg-[#F5B6C4]/35 border border-[#902E25]/20 rounded-[5px] px-6 py-12 text-center">
                <p className="text-xl font-extrabold text-[#902E25]">
                  Không tìm thấy món bạn đang tìm rồi!
                </p>
                <p className="mt-2 text-sm text-[#795149] max-w-md mx-auto">
                  Thử đổi từ khóa khác hoặc xem lại toàn bộ bánh kẹo đang có trên kệ nhà Emlee nhé.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-5 px-5 py-2.5 bg-[#902E25] text-[#FAF3E7] text-sm font-semibold rounded-[4px] hover:bg-[#57201E] transition-colors"
                >
                  Xem toàn bộ tiệm
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Buttermilk Yellow Order Guide + Dark Brown Footer */}
      <Footer
        settings={catalog.settings}
        meta={catalog.meta}
        onOpenAdmin={() => handleOpenAdmin()}
      />

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={addItem}
      />

      {/* Slide-Over Cart & Checkout Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        items={items}
        customerNote={customerNote}
        totalItems={totalItems}
        totalPriceVnd={totalPriceVnd}
        settings={catalog.settings}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onClearCart={clearCart}
        onNoteChange={setCustomerNote}
        onSubmitOrder={handleSubmitOrder}
      />

      {/* Order Success Screen */}
      <OrderSuccessModal
        order={submittedOrder}
        settings={catalog.settings}
        onClose={() => setSubmittedOrder(null)}
        onOpenAdminOrder={(orderId) => handleOpenAdmin(orderId)}
      />

      {/* Fixed Bottom Cart Bar on Mobile */}
      <MobileCartBar
        totalItems={totalItems}
        totalPriceVnd={totalPriceVnd}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Subtle Toast Feedback when adding items */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-6 right-4 z-40 max-w-xs sm:max-w-sm bg-[#FAF3E7] border border-[#902E25] rounded-[5px] px-4 py-3 flex items-center gap-3 shadow-sm"
        >
          <span className="w-6 h-6 bg-[#F5B6C4] text-[#902E25] border border-[#902E25]/25 rounded-[3px] inline-flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#902E25] flex-1">
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Đóng thông báo"
            className="text-[#795149] hover:text-[#902E25]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
