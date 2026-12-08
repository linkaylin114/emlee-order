import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  FolderPlus,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../../firebase';
import {
  checkUserIsAdmin,
  deleteCategory,
  deleteProductWithVariants,
  importStarterCatalogToFirestore,
  saveCategory,
  saveProductWithVariants,
  subscribeAdminCatalog,
  toggleProductVisibility,
  type AdminCatalogSnapshot,
  type CategoryInput,
  type FirestoreCategoryDoc,
  type FirestoreProductDoc,
  type FirestoreVariantDoc,
  type ProductInput,
} from '../../services/firestoreCatalog';
import { formatVnd, normalizeVietnamese } from '../../utils/format';
import { ProductImage } from '../ProductImage';
import { AdminCategoryModal } from './AdminCategoryModal';
import { AdminProductModal } from './AdminProductModal';

interface AdminCatalogManagerProps {
  onNotify: (message: string) => void;
}

type CatalogSubTab = 'products' | 'categories';
type VisibilityFilter = 'all' | 'active' | 'hidden';

export function AdminCatalogManager({ onNotify }: AdminCatalogManagerProps) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(auth.currentUser);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [authActionBusy, setAuthActionBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<AdminCatalogSnapshot>({
    categories: [],
    products: [],
    variants: [],
  });
  const [catalogLoading, setCatalogLoading] = useState<boolean>(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<CatalogSubTab>('products');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<FirestoreCategoryDoc | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<FirestoreProductDoc | null>(null);
  const [defaultCategoryIdForNewProduct, setDefaultCategoryIdForNewProduct] = useState<
    string | undefined
  >(undefined);

  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [seedingStarter, setSeedingStarter] = useState<boolean>(false);

  // Track Firebase Auth + Admin role verification
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setIsAdmin(false);
        setAuthChecking(false);
        return;
      }
      setAuthChecking(true);
      const ok = await checkUserIsAdmin(user);
      if (!active) return;
      setIsAdmin(ok);
      setAuthChecking(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Subscribe to full Admin catalog (active + draft items) once verified
  useEffect(() => {
    if (!firebaseUser || !isAdmin) {
      setSnapshot({ categories: [], products: [], variants: [] });
      return;
    }

    setCatalogLoading(true);
    setCatalogError(null);
    const unsubscribe = subscribeAdminCatalog(
      (data) => {
        setSnapshot(data);
        setCatalogLoading(false);
        setCatalogError(null);
      },
      (err) => {
        setCatalogLoading(false);
        setCatalogError(
          err instanceof Error
            ? 'Không thể tải danh mục từ Firestore. Vui lòng kiểm tra quyền truy cập.'
            : 'Đã xảy ra lỗi khi kết nối cơ sở dữ liệu.'
        );
      }
    );

    return () => unsubscribe();
  }, [firebaseUser, isAdmin]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, FirestoreCategoryDoc>();
    for (const c of snapshot.categories) {
      map.set(c.category_id, c);
    }
    return map;
  }, [snapshot.categories]);

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, FirestoreVariantDoc[]>();
    for (const v of snapshot.variants) {
      const list = map.get(v.product_id) || [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [snapshot.variants]);

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of snapshot.products) {
      map.set(p.category_id, (map.get(p.category_id) || 0) + 1);
    }
    return map;
  }, [snapshot.products]);

  const filteredProducts = useMemo(() => {
    const q = normalizeVietnamese(searchQuery);
    return snapshot.products.filter((prod) => {
      if (filterCategoryId !== 'all' && prod.category_id !== filterCategoryId) {
        return false;
      }
      if (visibilityFilter === 'active' && !prod.is_active) {
        return false;
      }
      if (visibilityFilter === 'hidden' && prod.is_active) {
        return false;
      }
      if (q) {
        const catName = categoryMap.get(prod.category_id)?.name || '';
        const prodVariants = variantsByProduct.get(prod.product_id) || [];
        const haystack = normalizeVietnamese(
          [
            prod.name,
            prod.brand,
            catName,
            ...prodVariants.map((v) => `${v.variant_name} ${v.sku}`),
          ].join(' ')
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    snapshot.products,
    filterCategoryId,
    visibilityFilter,
    searchQuery,
    categoryMap,
    variantsByProduct,
  ]);

  const handleSignIn = async () => {
    setAuthActionBusy(true);
    setAuthError(null);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Đăng nhập không thành công.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Không thể đăng nhập bằng Google. Vui lòng thử lại.');
      }
    } finally {
      setAuthActionBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthActionBusy(true);
    try {
      await signOutAdmin();
      onNotify('Đã đăng xuất tài khoản quản trị');
    } finally {
      setAuthActionBusy(false);
    }
  };

  const handleSaveCategory = async (input: CategoryInput) => {
    const savedId = await saveCategory(input);
    onNotify(input.category_id ? 'Đã cập nhật danh mục' : 'Đã tạo danh mục mới');
    return savedId;
  };

  const handleQuickCreateCategory = async (input: CategoryInput) => {
    const newId = await saveCategory(input);
    onNotify(`Đã tạo nhanh danh mục "${input.name}"`);
    return newId;
  };

  const handleDeleteCategory = async (category: FirestoreCategoryDoc) => {
    setBusyItemId(category.category_id);
    setCatalogError(null);
    try {
      await deleteCategory(category.category_id);
      setConfirmDeleteCategoryId(null);
      onNotify(`Đã xóa danh mục "${category.name}"`);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Không thể xóa danh mục này.'
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSaveProduct = async (
    input: ProductInput,
    existingVariants: FirestoreVariantDoc[]
  ) => {
    await saveProductWithVariants(input, existingVariants);
    onNotify(
      input.product_id
        ? `Đã lưu cập nhật cho "${input.name}"`
        : `Đã đăng sản phẩm "${input.name}"`
    );
  };

  const handleToggleProductActive = async (product: FirestoreProductDoc) => {
    const prodVariants = variantsByProduct.get(product.product_id) || [];
    const nextActive = !product.is_active;
    setBusyItemId(product.product_id);
    setCatalogError(null);
    try {
      await toggleProductVisibility(product, prodVariants, nextActive);
      onNotify(
        nextActive
          ? `Đã bật hiển thị "${product.name}" lên cửa hàng`
          : `Đã ẩn "${product.name}" khỏi cửa hàng`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Không thể đổi trạng thái sản phẩm.'
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDeleteProduct = async (product: FirestoreProductDoc) => {
    setBusyItemId(product.product_id);
    setCatalogError(null);
    try {
      await deleteProductWithVariants(product.product_id);
      setConfirmDeleteProductId(null);
      onNotify(`Đã xóa sản phẩm "${product.name}"`);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Không thể xóa sản phẩm.'
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleImportStarterCatalog = async () => {
    setSeedingStarter(true);
    setCatalogError(null);
    try {
      const result = await importStarterCatalogToFirestore();
      onNotify(
        `Đã nạp ${result.categoriesCount} danh mục và ${result.productsCount} sản phẩm mẫu`
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Không thể nạp dữ liệu mẫu.'
      );
    } finally {
      setSeedingStarter(false);
    }
  };

  const openNewCategoryModal = () => {
    setEditingCategory(null);
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: FirestoreCategoryDoc) => {
    setEditingCategory(cat);
    setCategoryModalOpen(true);
  };

  const openNewProductModal = (categoryId?: string) => {
    setEditingProduct(null);
    setDefaultCategoryIdForNewProduct(categoryId);
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: FirestoreProductDoc) => {
    setEditingProduct(prod);
    setDefaultCategoryIdForNewProduct(undefined);
    setProductModalOpen(true);
  };

  // Loading auth state
  if (authChecking) {
    return (
      <div className="border border-[#43302E]/18 rounded-[6px] bg-[#FAF9F7] px-6 py-16 text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#43302E] mx-auto" />
        <p className="mt-3 text-sm font-semibold text-[#43302E]">
          Đang kiểm tra phiên đăng nhập quản trị...
        </p>
      </div>
    );
  }

  // Unauthenticated gate
  if (!firebaseUser) {
    return (
      <div className="max-w-lg mx-auto my-6 border border-[#43302E]/25 rounded-[6px] bg-[#FAF9F7] p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-[6px] bg-[#FFF1B5] border border-[#43302E]/25 flex items-center justify-center text-[#43302E]">
          <Package className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-[#43302E]">
            Đăng nhập để quản lý Sản phẩm &amp; Danh mục
          </h2>
          <p className="mt-1.5 text-sm text-[#755E5B] leading-relaxed">
            Dữ liệu danh mục, sản phẩm, phân loại giá và hình ảnh được lưu trực tiếp trên
            Firebase Firestore và đồng bộ ngay ra cửa hàng. Vui lòng đăng nhập bằng tài khoản
            Google quản trị để chỉnh sửa.
          </p>
        </div>

        {authError && (
          <div className="p-3 bg-[#FEF2F2] border border-[#DC2626]/40 rounded-[4px] text-xs font-medium text-[#991B1B]">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={authActionBusy}
          className="h-11 px-5 bg-[#43302E] hover:bg-[#2E201F] text-white rounded-[4px] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {authActionBusy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          <span>Đăng nhập bằng Google</span>
        </button>
      </div>
    );
  }

  // Authenticated non-admin gate
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto my-6 border border-[#DC2626]/35 rounded-[6px] bg-[#FEF2F2]/60 p-6 sm:p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-[6px] bg-white border border-[#DC2626]/35 flex items-center justify-center text-[#991B1B]">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-[#43302E]">
            Tài khoản chưa có quyền quản trị
          </h2>
          <p className="mt-1.5 text-sm text-[#755E5B] leading-relaxed">
            Bạn đang đăng nhập với email{' '}
            <strong className="text-[#43302E]">{firebaseUser.email || firebaseUser.uid}</strong>.
            Chỉ chủ cửa hàng hoặc quản trị viên được cấp quyền mới có thể thêm, sửa, xóa sản phẩm.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleSignIn}
            disabled={authActionBusy}
            className="h-10 px-4 bg-[#43302E] text-white rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đổi tài khoản Google</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={authActionBusy}
            className="h-10 px-4 bg-white border border-[#43302E]/25 text-[#43302E] rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>
    );
  }

  const isCatalogEmpty =
    !catalogLoading && snapshot.categories.length === 0 && snapshot.products.length === 0;

  return (
    <div className="space-y-6">
      {/* Page Heading + Signed-In Account + Primary Actions */}
      <div className="pb-4 border-b border-[#43302E]/15 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#755E5B]">
            <span className="font-semibold">Emlee Order · Quản lý Kệ hàng</span>
            <span>·</span>
            <span className="font-medium text-[#43302E]">
              Quản trị viên: {firebaseUser.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={authActionBusy}
              className="inline-flex items-center gap-1 text-[#755E5B] hover:text-[#43302E] underline underline-offset-2"
            >
              <LogOut className="w-3 h-3" />
              <span>Đăng xuất</span>
            </button>
          </div>

          <h1 className="mt-1 text-2xl sm:text-[28px] leading-tight text-[#43302E]">
            <span className="font-extrabold tracking-[-0.02em]">Sản phẩm &amp; </span>
            <span className="font-editorial italic font-semibold highlight-butter">
              Danh mục
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewCategoryModal}
            className="h-10 px-3.5 bg-white hover:bg-[#FAF9F7] border border-[#43302E]/30 hover:border-[#43302E] text-[#43302E] rounded-[4px] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Thêm danh mục</span>
          </button>
          <button
            type="button"
            onClick={() => openNewProductModal()}
            className="h-10 px-4 bg-[#43302E] hover:bg-[#2E201F] text-white rounded-[4px] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      {catalogError && (
        <div
          role="alert"
          className="p-3.5 bg-[#FEF2F2] border border-[#DC2626]/40 rounded-[4px] flex items-center justify-between gap-3 text-xs font-medium text-[#991B1B]"
        >
          <span>{catalogError}</span>
          <button
            type="button"
            onClick={() => setCatalogError(null)}
            aria-label="Đóng thông báo lỗi"
            className="shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Sub-tabs: Products / Categories */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Chọn mục quản lý kệ hàng"
          className="inline-flex p-1 bg-[#FAF9F7] border border-[#43302E]/20 rounded-[4px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'products'}
            onClick={() => setSubTab('products')}
            className={`h-9 px-3.5 rounded-[3px] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              subTab === 'products'
                ? 'bg-[#43302E] text-white'
                : 'text-[#43302E] hover:bg-white'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Sản phẩm ({snapshot.products.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'categories'}
            onClick={() => setSubTab('categories')}
            className={`h-9 px-3.5 rounded-[3px] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              subTab === 'categories'
                ? 'bg-[#43302E] text-white'
                : 'text-[#43302E] hover:bg-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Danh mục ({snapshot.categories.length})</span>
          </button>
        </div>

        <span className="text-xs text-[#755E5B]">
          Mọi thay đổi tự động cập nhật ra trang bán hàng
        </span>
      </div>

      {catalogLoading ? (
        <div className="border border-[#43302E]/18 rounded-[6px] bg-[#FAF9F7] px-6 py-16 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#43302E] mx-auto" />
          <p className="mt-2.5 text-sm font-semibold text-[#43302E]">
            Đang tải danh mục và sản phẩm từ Firestore...
          </p>
        </div>
      ) : isCatalogEmpty ? (
        <div className="border border-[#43302E]/20 rounded-[6px] bg-[#FAF9F7] p-6 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-[6px] bg-[#FFF1B5] border border-[#43302E]/25 flex items-center justify-center text-[#43302E]">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto">
            <h2 className="text-lg font-extrabold text-[#43302E]">
              Kệ hàng Firestore hiện đang trống
            </h2>
            <p className="mt-1.5 text-sm text-[#755E5B] leading-relaxed">
              Bạn có thể nạp nhanh bộ 5 danh mục và 5 sản phẩm mẫu của Emlee để chỉnh sửa,
              hoặc tự tạo mới từ đầu.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleImportStarterCatalog}
              disabled={seedingStarter}
              className="h-10 px-4 bg-[#FFF1B5] hover:bg-[#F6F0A3] border border-[#43302E] text-[#43302E] rounded-[4px] text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {seedingStarter ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {seedingStarter
                  ? 'Đang nạp dữ liệu...'
                  : 'Nạp 5 danh mục & 5 sản phẩm mẫu'}
              </span>
            </button>
            <button
              type="button"
              onClick={openNewCategoryModal}
              className="h-10 px-4 bg-white border border-[#43302E]/30 hover:border-[#43302E] text-[#43302E] rounded-[4px] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Tạo danh mục đầu tiên</span>
            </button>
          </div>
        </div>
      ) : subTab === 'products' ? (
        /* PRODUCTS MANAGEMENT TAB */
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="sm:col-span-2 lg:col-span-6 relative">
              <Search
                className="w-4 h-4 text-[#755E5B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên sản phẩm, thương hiệu, mã SKU..."
                aria-label="Tìm kiếm sản phẩm"
                className="w-full h-10 pl-10 pr-8 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] placeholder:text-[#755E5B]/75 focus:outline-none focus:border-[#43302E]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center text-[#755E5B] hover:text-[#43302E]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="admin-cat-filter" className="sr-only">
                Lọc theo danh mục
              </label>
              <select
                id="admin-cat-filter"
                value={filterCategoryId}
                onChange={(e) => setFilterCategoryId(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
              >
                <option value="all">Danh mục: Tất cả</option>
                {snapshot.categories.map((cat) => (
                  <option key={cat.category_id} value={cat.category_id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="admin-vis-filter" className="sr-only">
                Lọc trạng thái hiển thị
              </label>
              <select
                id="admin-vis-filter"
                value={visibilityFilter}
                onChange={(e) => setVisibilityFilter(e.target.value as VisibilityFilter)}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
              >
                <option value="all">Hiển thị: Tất cả</option>
                <option value="active">Đang bán trên web</option>
                <option value="hidden">Đang tạm ẩn</option>
              </select>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="border border-[#43302E]/20 rounded-[4px] bg-[#FAF9F7] px-6 py-12 text-center space-y-3">
              <p className="text-base font-bold text-[#43302E]">
                Chưa có sản phẩm nào khớp bộ lọc
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {(searchQuery || filterCategoryId !== 'all' || visibilityFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterCategoryId('all');
                      setVisibilityFilter('all');
                    }}
                    className="h-9 px-3.5 bg-white border border-[#43302E]/25 rounded-[4px] text-xs font-semibold text-[#43302E]"
                  >
                    Xóa bộ lọc
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    openNewProductModal(filterCategoryId !== 'all' ? filterCategoryId : undefined)
                  }
                  className="h-9 px-3.5 bg-[#43302E] text-white rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm sản phẩm mới</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Product Table */}
              <div className="hidden lg:block border border-[#43302E]/20 rounded-[4px] overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAF9F7] border-b border-[#43302E]/15 text-[11px] font-bold text-[#755E5B]">
                      <th className="py-3 px-4">Sản phẩm</th>
                      <th className="py-3 px-3">Danh mục</th>
                      <th className="py-3 px-3">Phân loại &amp; Giá</th>
                      <th className="py-3 px-3">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#43302E]/12 text-sm">
                    {filteredProducts.map((prod) => {
                      const cat = categoryMap.get(prod.category_id);
                      const vars = variantsByProduct.get(prod.product_id) || [];
                      const prices = vars.map((v) => v.price_vnd).filter((p) => p > 0);
                      const minPrice = prices.length ? Math.min(...prices) : 0;
                      const maxPrice = prices.length ? Math.max(...prices) : 0;
                      const isBusy = busyItemId === prod.product_id;

                      return (
                        <tr key={prod.product_id} className="hover:bg-[#FAF9F7]/70">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 rounded-[4px] overflow-hidden border border-[#43302E]/15 shrink-0 bg-[#FAF9F7]">
                                <ProductImage
                                  key={prod.image_urls[0] || prod.product_id}
                                  src={prod.image_urls[0]}
                                  alt={prod.name}
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-[#43302E] truncate max-w-[280px]">
                                    {prod.name}
                                  </span>
                                  {prod.is_featured && (
                                    <Star
                                      className="w-3.5 h-3.5 text-[#D97706] fill-[#FDE047] shrink-0"
                                      aria-label="Nổi bật"
                                    />
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-[#755E5B] mt-0.5">
                                  <span>{prod.brand || 'Không rõ hãng'}</span>
                                  <span>·</span>
                                  <span className="price-num">{prod.image_urls.length} ảnh</span>
                                  {prod.badge_text && (
                                    <span className="px-1.5 py-0.5 bg-[#FFF1B5] border border-[#43302E]/20 rounded-[2px] text-[10px] font-bold text-[#43302E]">
                                      {prod.badge_text}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-xs font-semibold text-[#43302E]">
                            {cat ? cat.name : 'Chưa phân loại'}
                          </td>

                          <td className="py-3 px-3">
                            <span className="block font-bold text-[#43302E] price-num whitespace-nowrap">
                              {prices.length === 0
                                ? 'Chưa có giá'
                                : minPrice === maxPrice
                                  ? formatVnd(minPrice)
                                  : `${formatVnd(minPrice)} – ${formatVnd(maxPrice)}`}
                            </span>
                            <span className="block text-xs text-[#755E5B] price-num">
                              {vars.length} phân loại
                            </span>
                          </td>

                          <td className="py-3 px-3">
                            <button
                              type="button"
                              onClick={() => handleToggleProductActive(prod)}
                              disabled={isBusy}
                              className={`h-7 px-2.5 rounded-[3px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                                prod.is_active
                                  ? 'bg-[#ECFDF3] border-[#15803D]/30 text-[#166534] hover:bg-[#DCFCE7]'
                                  : 'bg-[#FAF9F7] border-[#43302E]/25 text-[#755E5B] hover:text-[#43302E]'
                              }`}
                            >
                              {prod.is_active ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Đang bán</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Đang ẩn</span>
                                </>
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-4 text-right">
                            {confirmDeleteProductId === prod.product_id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(prod)}
                                  disabled={isBusy}
                                  className="h-8 px-2.5 bg-[#B42318] text-white rounded-[3px] text-xs font-semibold"
                                >
                                  {isBusy ? 'Đang xóa...' : 'Xác nhận xóa'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProductId(null)}
                                  className="h-8 px-2 bg-white border border-[#43302E]/25 text-[#43302E] rounded-[3px] text-xs font-medium"
                                >
                                  Hủy
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditProductModal(prod)}
                                  className="h-8 px-2.5 bg-white hover:bg-[#FFF1B5]/60 border border-[#43302E]/25 rounded-[3px] text-xs font-semibold text-[#43302E] inline-flex items-center gap-1"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Sửa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProductId(prod.product_id)}
                                  aria-label={`Xóa ${prod.name}`}
                                  className="h-8 w-8 bg-white hover:bg-[#FEF2F2] border border-[#43302E]/20 rounded-[3px] inline-flex items-center justify-center text-[#B42318]"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile & Tablet Product Cards */}
              <div className="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredProducts.map((prod) => {
                  const cat = categoryMap.get(prod.category_id);
                  const vars = variantsByProduct.get(prod.product_id) || [];
                  const prices = vars.map((v) => v.price_vnd).filter((p) => p > 0);
                  const minPrice = prices.length ? Math.min(...prices) : 0;
                  const maxPrice = prices.length ? Math.max(...prices) : 0;
                  const isBusy = busyItemId === prod.product_id;

                  return (
                    <div
                      key={prod.product_id}
                      className="p-3.5 border border-[#43302E]/20 rounded-[4px] bg-white space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-16 rounded-[4px] overflow-hidden border border-[#43302E]/15 shrink-0 bg-[#FAF9F7]">
                          <ProductImage
                            key={prod.image_urls[0] || prod.product_id}
                            src={prod.image_urls[0]}
                            alt={prod.name}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-extrabold text-[#43302E] line-clamp-2">
                            {prod.name}
                          </h3>
                          <p className="text-xs text-[#755E5B] mt-0.5">
                            {cat ? cat.name : 'Chưa phân loại'} · {vars.length} phân loại
                          </p>
                          <p className="text-sm font-bold text-[#43302E] price-num mt-1">
                            {prices.length === 0
                              ? 'Chưa có giá'
                              : minPrice === maxPrice
                                ? formatVnd(minPrice)
                                : `${formatVnd(minPrice)} – ${formatVnd(maxPrice)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#43302E]/10">
                        <button
                          type="button"
                          onClick={() => handleToggleProductActive(prod)}
                          disabled={isBusy}
                          className={`h-8 px-2.5 rounded-[3px] border text-xs font-semibold inline-flex items-center gap-1 ${
                            prod.is_active
                              ? 'bg-[#ECFDF3] border-[#15803D]/30 text-[#166534]'
                              : 'bg-[#FAF9F7] border-[#43302E]/25 text-[#755E5B]'
                          }`}
                        >
                          {prod.is_active ? (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Đang bán</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Đang ẩn</span>
                            </>
                          )}
                        </button>

                        {confirmDeleteProductId === prod.product_id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(prod)}
                              disabled={isBusy}
                              className="h-8 px-2.5 bg-[#B42318] text-white rounded-[3px] text-xs font-semibold"
                            >
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProductId(null)}
                              className="h-8 px-2 bg-white border border-[#43302E]/25 text-[#43302E] rounded-[3px] text-xs"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditProductModal(prod)}
                              className="h-8 px-3 bg-white border border-[#43302E]/25 rounded-[3px] text-xs font-semibold text-[#43302E] inline-flex items-center gap-1"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProductId(prod.product_id)}
                              aria-label={`Xóa ${prod.name}`}
                              className="h-8 w-8 bg-white border border-[#43302E]/20 rounded-[3px] inline-flex items-center justify-center text-[#B42318]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        /* CATEGORIES MANAGEMENT TAB */
        <div className="space-y-3">
          {snapshot.categories.length === 0 ? (
            <div className="border border-[#43302E]/20 rounded-[4px] bg-[#FAF9F7] px-6 py-12 text-center space-y-3">
              <p className="text-base font-bold text-[#43302E]">Chưa có danh mục nào</p>
              <button
                type="button"
                onClick={openNewCategoryModal}
                className="h-9 px-4 bg-[#43302E] text-white rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Tạo danh mục đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {snapshot.categories.map((cat) => {
                const count = productCountByCategory.get(cat.category_id) || 0;
                const isBusy = busyItemId === cat.category_id;

                return (
                  <div
                    key={cat.category_id}
                    className="p-4 border border-[#43302E]/20 rounded-[4px] bg-white flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-[#43302E]">
                            {cat.name}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-[3px] border text-[11px] font-semibold ${
                              cat.is_active
                                ? 'bg-[#ECFDF3] border-[#15803D]/30 text-[#166534]'
                                : 'bg-[#FAF9F7] border-[#43302E]/20 text-[#755E5B]'
                            }`}
                          >
                            {cat.is_active ? 'Đang hiện' : 'Đang ẩn'}
                          </span>
                        </div>
                        {cat.description && (
                          <p className="mt-1 text-xs text-[#755E5B] leading-relaxed">
                            {cat.description}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <span className="block text-sm font-extrabold text-[#43302E] price-num">
                          {count} sản phẩm
                        </span>
                        <span className="block text-[11px] text-[#755E5B] price-num">
                          Thứ tự #{cat.sort_order}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-[#43302E]/10 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openNewProductModal(cat.category_id)}
                        className="h-8 px-2.5 bg-[#FFF1B5]/70 hover:bg-[#FFF1B5] border border-[#43302E]/25 rounded-[3px] text-xs font-bold text-[#43302E] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm SP vào danh mục</span>
                      </button>

                      {confirmDeleteCategoryId === cat.category_id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat)}
                            disabled={isBusy}
                            className="h-8 px-2.5 bg-[#B42318] text-white rounded-[3px] text-xs font-semibold"
                          >
                            {isBusy ? 'Đang xóa...' : 'Xác nhận xóa'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(null)}
                            className="h-8 px-2 bg-white border border-[#43302E]/25 text-[#43302E] rounded-[3px] text-xs"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCategoryModal(cat)}
                            className="h-8 px-2.5 bg-white hover:bg-[#FAF9F7] border border-[#43302E]/25 rounded-[3px] text-xs font-semibold text-[#43302E] inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCategoryId(cat.category_id)}
                            aria-label={`Xóa danh mục ${cat.name}`}
                            className="h-8 w-8 bg-white hover:bg-[#FEF2F2] border border-[#43302E]/20 rounded-[3px] inline-flex items-center justify-center text-[#B42318]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <AdminCategoryModal
        isOpen={categoryModalOpen}
        initialCategory={editingCategory}
        nextSortOrder={snapshot.categories.length + 1}
        onClose={() => setCategoryModalOpen(false)}
        onSave={async (input) => {
          await handleSaveCategory(input);
        }}
      />

      <AdminProductModal
        isOpen={productModalOpen}
        firebaseUser={firebaseUser}
        categories={snapshot.categories}
        initialProduct={editingProduct}
        initialVariants={
          editingProduct ? variantsByProduct.get(editingProduct.product_id) || [] : []
        }
        defaultCategoryId={defaultCategoryIdForNewProduct}
        nextSortOrder={snapshot.products.length + 1}
        onClose={() => setProductModalOpen(false)}
        onSaveProduct={handleSaveProduct}
        onQuickCreateCategory={handleQuickCreateCategory}
      />
    </div>
  );
}
