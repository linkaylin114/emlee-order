import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import type { CatalogPayload, CatalogProduct, SortOption } from './types/catalog';
import type { CustomerCheckoutInfo, OrderRecord } from './types/order';
import { getDemoCatalogPayload } from './data/demoCatalog';
import { normalizeVietnamese } from './utils/format';
import { useCart } from './hooks/useCart';
import { useOrders } from './hooks/useOrders';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { CollectionsStrip, type QuickShelfKey } from './components/CollectionsStrip';
import { CatalogToolbar } from './components/CatalogToolbar';
import { ProductCard } from './components/ProductCard';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { OrderSuccessModal } from './components/OrderSuccessModal';
import { MobileCartBar } from './components/MobileCartBar';
import { Footer } from './components/Footer';
import { ScrapbookHeading } from './components/ScrapbookMotifs';
import { AdminDashboard, type AdminTab } from './components/admin/AdminDashboard';
import {
  hydrateFirestoreCatalog,
  subscribePublicCatalog,
  type AdminCatalogSnapshot,
} from './services/firestoreCatalog';

function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

function getInitialAdminTab(pathname: string): AdminTab {
  if (pathname.startsWith('/admin/catalog') || pathname.startsWith('/admin/products')) {
    return 'catalog';
  }
  return 'overview';
}

export default function App() {
  // Lightweight History API routing for Storefront (/) and Admin Dashboard (/admin)
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [adminInitialOrderId, setAdminInitialOrderId] = useState<string | null>(null);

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

  // Shared orders state (persisted in localStorage so storefront submissions appear immediately in /admin)
  const { orders, createOrder, updateOrder, resetDemoOrders } = useOrders();

  // Storefront catalog state
  const [catalog, setCatalog] = useState<CatalogPayload>(() => getDemoCatalogPayload());
  const [catalogSyncStatus, setCatalogSyncStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const apiSourceRef = useRef<'demo' | 'google_sheets'>('demo');
  const firestoreSnapshotRef = useRef<AdminCatalogSnapshot | null>(null);

  // Catalog filter & sort states
  const [activeCategoryId, setActiveCategoryId] = useState<string>('all');
  const [activeShelfKey, setActiveShelfKey] = useState<QuickShelfKey>('all');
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
  const fetchCatalog = useCallback(async (signal?: AbortSignal) => {
    setCatalogSyncStatus('loading');
    try {
      const res = await fetch('/api/catalog', { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as CatalogPayload | null;
      if (data && Array.isArray(data.products)) {
        const isGoogleSheets = data.meta?.source === 'google_sheets';
        apiSourceRef.current = isGoogleSheets ? 'google_sheets' : 'demo';

        const fsSnap = firestoreSnapshotRef.current;
        const hasFirestoreCatalog =
          Boolean(fsSnap) &&
          ((fsSnap?.categories.length ?? 0) > 0 || (fsSnap?.products.length ?? 0) > 0);

        if (isGoogleSheets || !hasFirestoreCatalog) {
          if (data.products.length > 0) {
            setCatalog(data);
          }
        } else if (fsSnap) {
          setCatalog(hydrateFirestoreCatalog(fsSnap));
        }
      }
      setCatalogSyncStatus('idle');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setCatalogSyncStatus('error');
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(controller.signal);
    return () => controller.abort();
  }, [fetchCatalog]);

  // Real-time Firestore public catalog subscription (takes precedence over demo data when populated)
  useEffect(() => {
    const unsubscribe = subscribePublicCatalog(
      (snapshot) => {
        firestoreSnapshotRef.current = snapshot;
        const hasFirestoreItems =
          snapshot.categories.length > 0 || snapshot.products.length > 0;
        if (hasFirestoreItems && apiSourceRef.current !== 'google_sheets') {
          setCatalog(hydrateFirestoreCatalog(snapshot));
        }
      },
      (err) => {
        console.warn('Firestore public catalog subscription unavailable:', err);
      }
    );
    return () => unsubscribe();
  }, []);

  // Reset active category filter if it is removed or hidden in live updates
  useEffect(() => {
    if (
      activeCategoryId !== 'all' &&
      !catalog.categories.some((c) => c.category_id === activeCategoryId)
    ) {
      setActiveCategoryId('all');
    }
  }, [activeCategoryId, catalog.categories]);

  const availableBrands = useMemo(() => {
    const unique = new Set<string>();
    for (const product of catalog.products) {
      if (product.brand) unique.add(product.brand);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [catalog.products]);

  const heroCollageProducts = useMemo(() => {
    const preferredIds = ['prod_01', 'prod_02', 'prod_04'];
    const preferred = preferredIds
      .map((id) => catalog.products.find((p) => p.product_id === id))
      .filter((p): p is CatalogProduct => Boolean(p));

    if (preferred.length >= 3) return preferred;
    const seen = new Set(preferred.map((p) => p.product_id));
    const extras = catalog.products.filter((p) => !seen.has(p.product_id));
    return [...preferred, ...extras].slice(0, 3);
  }, [catalog.products]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeVietnamese(searchQuery);

    const matched = catalog.products.filter((product) => {
      if (activeCategoryId !== 'all' && product.category_id !== activeCategoryId) {
        return false;
      }
      if (activeShelfKey === 'featured' && !product.is_featured) {
        return false;
      }
      if (
        activeShelfKey !== 'all' &&
        activeShelfKey !== 'featured' &&
        activeShelfKey !== 'newest' &&
        !product.collection_ids.includes(activeShelfKey)
      ) {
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
            product.category?.name || '',
            ...product.variants.map((v) => v.variant_name),
          ].join(' ')
        );
        if (!searchable.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });

    const effectiveSort: SortOption =
      activeShelfKey === 'newest' && sortBy === 'default' ? 'newest' : sortBy;

    const sorted = [...matched];
    switch (effectiveSort) {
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
  }, [catalog.products, activeCategoryId, activeShelfKey, activeBrand, searchQuery, sortBy]);

  const handleScrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFocusSearch = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 280);
  };

  const handleSelectShelf = (key: QuickShelfKey) => {
    setActiveShelfKey(key);
    if (key === 'newest') {
      setSortBy('newest');
    } else if (sortBy === 'newest') {
      setSortBy('default');
    }
    handleScrollToCatalog();
  };

  const handleSortChange = (nextSort: SortOption) => {
    setSortBy(nextSort);
    if (activeShelfKey === 'newest' && nextSort !== 'newest') {
      setActiveShelfKey('all');
    }
  };

  const handleResetFilters = () => {
    setActiveCategoryId('all');
    setActiveShelfKey('all');
    setActiveBrand('all');
    setSearchQuery('');
    setSortBy('default');
  };

  const handleQuickAdd = (product: CatalogProduct) => {
    addItem(product, product.defaultVariant, 1);
  };

  const handleSubmitOrder = (customer: CustomerCheckoutInfo) => {
    if (items.length === 0) return;
    const created = createOrder(items, customer);
    clearCart({ silent: true });
    setIsCartOpen(false);
    setSubmittedOrder(created);
  };

  const handleOpenAdmin = (orderId?: string) => {
    setSubmittedOrder(null);
    setIsCartOpen(false);
    setAdminInitialOrderId(orderId ?? null);
    navigate('/admin');
  };

  // Render dedicated Admin Dashboard at /admin
  if (isAdminPath(pathname)) {
    return (
      <AdminDashboard
        orders={orders}
        initialTab={getInitialAdminTab(pathname)}
        initialSelectedOrderId={adminInitialOrderId}
        onUpdateOrder={updateOrder}
        onResetDemoOrders={resetDemoOrders}
        onBackToStorefront={() => {
          setAdminInitialOrderId(null);
          navigate('/');
        }}
      />
    );
  }

  const activeCollection = catalog.collections.find((c) => c.collection_id === activeShelfKey);

  return (
    <div
      className={`min-h-screen bg-[#FDF9F0] text-[#4A2511] flex flex-col ${
        totalItems > 0 ? 'pb-16 md:pb-0' : ''
      }`}
    >
      {/* Announcement Bar (Pastel Blue) + Sticky Warm Cream Header */}
      <Header
        announcementText={catalog.settings.order_batch_note}
        cartCount={totalItems}
        onOpenCart={() => setIsCartOpen(true)}
        onFocusSearch={handleFocusSearch}
      />

      {/* Main Content */}
      <main className="flex-1">
        {/* Centered Scrapbook Cover Hero with Candy Stickers & Pinned Mini Stamps */}
        <HeroBanner
          settings={catalog.settings}
          collageProducts={heroCollageProducts}
          onExploreCatalog={handleScrollToCatalog}
          onSelectFeatured={() => handleSelectShelf('featured')}
          onOpenProduct={setSelectedProduct}
        />

        {/* Scrapbook Directory Sheet: Curated Collections & Featured/New Shelf */}
        <CollectionsStrip
          collections={catalog.collections}
          activeFilterKey={activeShelfKey}
          onSelectShelf={handleSelectShelf}
        />

        {/* Warm Cream Paper Product Catalog Section */}
        <section
          id="catalog"
          ref={catalogSectionRef}
          className="scroll-mt-20 bg-[#FDF9F0] py-10 sm:py-14"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Scrapbook Cursor-Bracket Catalog Heading */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
              <div>
                <ScrapbookHeading as="h2" size="xl" showAsterisk="right">
                  {activeShelfKey === 'featured'
                    ? 'Món ngon không thể bỏ qua'
                    : activeShelfKey === 'newest'
                      ? 'Hàng mới lên kệ!'
                      : activeCollection
                        ? activeCollection.name
                        : 'Tiệm tạp hóa nhà Emlee'}
                </ScrapbookHeading>
                <p className="mt-2 text-sm sm:text-[15px] text-[#7A5C4B]">
                  Hôm nay cả nhà thèm món gì ta?
                </p>
              </div>

              {catalog.meta.isDemoData && (
                <p className="text-xs text-[#7A5C4B]">
                  Bản xem trước dữ liệu mẫu · Đơn vị VNĐ
                </p>
              )}
            </div>

            {/* Non-intrusive Sync Error Banner with Retry (keeps demo catalog usable) */}
            {catalogSyncStatus === 'error' && (
              <div
                role="alert"
                className="mb-4 px-4 py-2.5 bg-[#F6F0A3]/65 border border-[#4A2511]/20 rounded-[4px] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A2511]"
              >
                <span>
                  Chưa thể đồng bộ lại danh mục từ máy chủ — đang hiển thị danh mục mẫu dự phòng.
                </span>
                <button
                  type="button"
                  onClick={() => fetchCatalog()}
                  className="inline-flex items-center gap-1.5 font-bold underline underline-offset-2 hover:text-[#33180A]"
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
              hasShelfFilter={activeShelfKey !== 'all'}
              searchQuery={searchQuery}
              sortBy={sortBy}
              totalResults={filteredProducts.length}
              searchInputRef={searchInputRef}
              onSelectCategory={setActiveCategoryId}
              onSelectBrand={setActiveBrand}
              onSearchChange={setSearchQuery}
              onSortChange={handleSortChange}
              onResetFilters={handleResetFilters}
            />

            {/* Product Grid: 2 mobile · 3 tablet · 4–5 desktop */}
            {catalog.products.length === 0 ? (
              <div className="mt-8 bg-[#FFFDF8] border border-[#4A2511]/20 rounded-[5px] px-6 py-12 text-center">
                <p className="text-xl font-extrabold text-[#4A2511]">
                  Kệ hàng đang được cập nhật món mới!
                </p>
                <p className="mt-2 text-sm text-[#7A5C4B] max-w-md mx-auto">
                  Hiện chưa có sản phẩm nào hiển thị. Bạn thử tải lại danh mục sau vài giây nhé.
                </p>
                <button
                  type="button"
                  onClick={() => fetchCatalog()}
                  disabled={catalogSyncStatus === 'loading'}
                  className="mt-5 px-5 py-2.5 bg-[#4A2511] text-[#FDF9F0] text-sm font-semibold rounded-[4px] hover:bg-[#33180A] disabled:opacity-60 inline-flex items-center gap-2 transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${catalogSyncStatus === 'loading' ? 'animate-spin' : ''}`} />
                  <span>{catalogSyncStatus === 'loading' ? 'Đang tải...' : 'Tải lại danh mục'}</span>
                </button>
              </div>
            ) : filteredProducts.length > 0 ? (
              <div className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.product_id}
                    product={product}
                    onOpenDetail={setSelectedProduct}
                    onQuickAdd={handleQuickAdd}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-8 bg-[#F6F0A3]/35 border border-[#4A2511]/20 rounded-[5px] px-6 py-12 text-center">
                <p className="text-xl font-extrabold text-[#4A2511]">
                  Không tìm thấy món bạn đang tìm rồi!
                </p>
                <p className="mt-2 text-sm text-[#7A5C4B] max-w-md mx-auto">
                  Thử đổi từ khóa khác hoặc xem lại toàn bộ bánh kẹo đang có trên kệ nhà Emlee nhé.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-5 px-5 py-2.5 bg-[#4A2511] text-[#FDF9F0] text-sm font-semibold rounded-[4px] hover:bg-[#33180A] transition-colors"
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
          className="fixed bottom-16 md:bottom-6 right-4 z-40 max-w-xs sm:max-w-sm bg-[#FDF9F0] border border-[#4A2511] rounded-[5px] px-4 py-3 flex items-center gap-3 shadow-sm"
        >
          <span className="w-6 h-6 bg-[#F6F0A3] text-[#4A2511] border border-[#4A2511]/25 rounded-[3px] inline-flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs sm:text-sm font-medium text-[#4A2511] flex-1">
            {toastMessage}
          </span>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Đóng thông báo"
            className="text-[#7A5C4B] hover:text-[#4A2511]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
