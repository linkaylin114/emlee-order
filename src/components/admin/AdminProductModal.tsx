import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEMO_COLLECTIONS, EMLEE_PRESET_IMAGES } from '../../data/demoCatalog';
import {
  uploadAdminImageFile,
  type CategoryInput,
  type FirestoreCategoryDoc,
  type FirestoreProductDoc,
  type FirestoreVariantDoc,
  type ProductInput,
  type VariantInput,
} from '../../services/firestoreCatalog';
import { ProductImage } from '../ProductImage';

interface AdminProductModalProps {
  isOpen: boolean;
  firebaseUser: User | null;
  categories: FirestoreCategoryDoc[];
  initialProduct: FirestoreProductDoc | null;
  initialVariants: FirestoreVariantDoc[];
  defaultCategoryId?: string;
  nextSortOrder: number;
  onClose: () => void;
  onSaveProduct: (
    input: ProductInput,
    existingVariants: FirestoreVariantDoc[]
  ) => Promise<void>;
  onQuickCreateCategory: (input: CategoryInput) => Promise<string>;
}

interface EditableVariantRow {
  localKey: string;
  variant_id?: string;
  variant_name: string;
  flavor: string;
  weight_or_pack: string;
  price_vnd: string;
  compare_at_price_vnd: string;
  sku: string;
  image_index: number;
  in_stock: boolean;
  is_default: boolean;
}

function makeEmptyVariantRow(index: number, isDefault = false): EditableVariantRow {
  return {
    localKey: `var_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    variant_name: index === 0 ? 'Tiêu chuẩn' : '',
    flavor: '',
    weight_or_pack: '',
    price_vnd: '',
    compare_at_price_vnd: '',
    sku: '',
    image_index: -1,
    in_stock: true,
    is_default: isDefault,
  };
}

export function AdminProductModal({
  isOpen,
  firebaseUser,
  categories,
  initialProduct,
  initialVariants,
  defaultCategoryId,
  nextSortOrder,
  onClose,
  onSaveProduct,
  onQuickCreateCategory,
}: AdminProductModalProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [collectionIds, setCollectionIds] = useState<string[]>([]);
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [origin, setOrigin] = useState('');
  const [shelfLife, setShelfLife] = useState('');
  const [storageNote, setStorageNote] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [showPresetPicker, setShowPresetPicker] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [variants, setVariants] = useState<EditableVariantRow[]>([makeEmptyVariantRow(0, true)]);

  // Inline quick category creation inside product editor
  const [showQuickCat, setShowQuickCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [creatingQuickCat, setCreatingQuickCat] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setNewImageUrl('');
    setShowPresetPicker(false);
    setShowQuickCat(false);
    setQuickCatName('');

    if (initialProduct) {
      setName(initialProduct.name);
      setBrand(initialProduct.brand || '');
      setCategoryId(initialProduct.category_id || categories[0]?.category_id || '');
      setCollectionIds(initialProduct.collection_ids || []);
      setShortDescription(initialProduct.short_description || '');
      setDescription(initialProduct.description || '');
      setOrigin(initialProduct.origin || '');
      setShelfLife(initialProduct.shelf_life || '');
      setStorageNote(initialProduct.storage_note || '');
      setBadgeText(initialProduct.badge_text || '');
      setSortOrder(String(initialProduct.sort_order));
      setIsFeatured(initialProduct.is_featured);
      setIsActive(initialProduct.is_active);
      setImageUrls(initialProduct.image_urls || []);

      if (initialVariants.length > 0) {
        setVariants(
          [...initialVariants]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((v) => ({
              localKey: v.variant_id,
              variant_id: v.variant_id,
              variant_name: v.variant_name,
              flavor: v.flavor || '',
              weight_or_pack: v.weight_or_pack || '',
              price_vnd: String(v.price_vnd),
              compare_at_price_vnd:
                v.compare_at_price_vnd > 0 ? String(v.compare_at_price_vnd) : '',
              sku: v.sku || '',
              image_index: v.image_index ?? -1,
              in_stock: v.in_stock,
              is_default: v.is_default,
            }))
        );
      } else {
        setVariants([makeEmptyVariantRow(0, true)]);
      }
    } else {
      setName('');
      setBrand('');
      setCategoryId(defaultCategoryId || categories[0]?.category_id || '');
      setCollectionIds([]);
      setShortDescription('');
      setDescription('');
      setOrigin('Nội địa Trung');
      setShelfLife('');
      setStorageNote('');
      setBadgeText('');
      setSortOrder(String(nextSortOrder));
      setIsFeatured(false);
      setIsActive(true);
      setImageUrls([]);
      setVariants([makeEmptyVariantRow(0, true)]);
    }
  }, [isOpen, initialProduct, initialVariants, categories, defaultCategoryId, nextSortOrder]);

  if (!isOpen) return null;

  const handleToggleCollection = (colId: string) => {
    setCollectionIds((prev) =>
      prev.includes(colId) ? prev.filter((id) => id !== colId) : [...prev, colId].slice(0, 10)
    );
  };

  const handleAddImageUrl = (rawUrl?: string) => {
    const candidate = (rawUrl ?? newImageUrl).trim();
    if (!candidate) return;
    if (imageUrls.length >= 10) {
      setError('Mỗi sản phẩm tối đa 10 hình ảnh.');
      return;
    }
    const isRelative = candidate.startsWith('/') && !candidate.startsWith('//');
    let isHttp = false;
    try {
      const parsed = new URL(candidate);
      isHttp = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      isHttp = false;
    }
    if (!isRelative && !isHttp) {
      setError('Link ảnh cần bắt đầu bằng https://, http:// hoặc đường dẫn nội bộ /...');
      return;
    }
    if (!imageUrls.includes(candidate)) {
      setImageUrls((prev) => [...prev, candidate]);
    }
    if (!rawUrl) setNewImageUrl('');
    setError(null);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!firebaseUser) {
      setError('Vui lòng đăng nhập Google trước khi tải ảnh.');
      return;
    }
    if (imageUrls.length >= 10) {
      setError('Mỗi sản phẩm tối đa 10 hình ảnh.');
      return;
    }

    setUploadingImage(true);
    setError(null);
    try {
      const uploadedUrl = await uploadAdminImageFile(firebaseUser, file);
      setImageUrls((prev) => [...prev, uploadedUrl]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleMoveImage = (idx: number, direction: 'left' | 'right' | 'cover') => {
    setImageUrls((prev) => {
      const copy = [...prev];
      if (direction === 'cover' && idx > 0) {
        const [picked] = copy.splice(idx, 1);
        copy.unshift(picked);
        return copy;
      }
      const target = direction === 'left' ? idx - 1 : idx + 1;
      if (target < 0 || target >= copy.length) return copy;
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleRemoveImage = (idx: number) => {
    setImageUrls((prev) => prev.filter((_, i) => i !== idx));
    setVariants((prev) =>
      prev.map((v) => ({
        ...v,
        image_index: v.image_index === idx ? -1 : v.image_index > idx ? v.image_index - 1 : v.image_index,
      }))
    );
  };

  const handleQuickCreateCategory = async () => {
    const trimmed = quickCatName.trim();
    if (!trimmed) return;
    setCreatingQuickCat(true);
    setError(null);
    try {
      const newCatId = await onQuickCreateCategory({
        name: trimmed,
        description: '',
        sort_order: categories.length + 1,
        is_active: true,
      });
      setCategoryId(newCatId);
      setQuickCatName('');
      setShowQuickCat(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo danh mục mới.');
    } finally {
      setCreatingQuickCat(false);
    }
  };

  const handleVariantChange = <K extends keyof EditableVariantRow>(
    localKey: string,
    field: K,
    value: EditableVariantRow[K]
  ) => {
    setVariants((prev) =>
      prev.map((v) => {
        if (field === 'is_default' && value === true) {
          return { ...v, is_default: v.localKey === localKey };
        }
        return v.localKey === localKey ? { ...v, [field]: value } : v;
      })
    );
  };

  const handleAddVariantRow = () => {
    if (variants.length >= 25) {
      setError('Mỗi sản phẩm tối đa 25 phân loại.');
      return;
    }
    setVariants((prev) => [...prev, makeEmptyVariantRow(prev.length, prev.length === 0)]);
  };

  const handleRemoveVariantRow = (localKey: string) => {
    setVariants((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((v) => v.localKey !== localKey);
      if (!filtered.some((v) => v.is_default)) {
        filtered[0] = { ...filtered[0], is_default: true };
      }
      return filtered;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!categoryId) {
      setError('Vui lòng chọn hoặc tạo một danh mục trước khi lưu sản phẩm.');
      return;
    }

    const parsedVariants: VariantInput[] = [];
    for (let i = 0; i < variants.length; i += 1) {
      const row = variants[i];
      const vName = row.variant_name.trim();
      const priceNum = Number.parseInt(row.price_vnd.replace(/[^\d]/g, ''), 10);
      const compareNum = row.compare_at_price_vnd
        ? Number.parseInt(row.compare_at_price_vnd.replace(/[^\d]/g, ''), 10) || 0
        : 0;

      if (!vName) {
        setError(`Phân loại #${i + 1} đang trống tên phân loại.`);
        return;
      }
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        setError(`Phân loại "${vName}" cần có giá bán lớn hơn 0đ.`);
        return;
      }

      parsedVariants.push({
        variant_id: row.variant_id,
        variant_name: vName,
        flavor: row.flavor.trim(),
        weight_or_pack: row.weight_or_pack.trim(),
        price_vnd: priceNum,
        compare_at_price_vnd: compareNum > priceNum ? compareNum : 0,
        sku: row.sku.trim(),
        image_index: row.image_index,
        in_stock: row.in_stock,
        is_default: row.is_default,
        sort_order: i + 1,
      });
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSaveProduct(
        {
          product_id: initialProduct?.product_id,
          name: trimmedName,
          brand: brand.trim(),
          category_id: categoryId,
          collection_ids: collectionIds,
          short_description: shortDescription.trim(),
          description: description.trim() || shortDescription.trim(),
          origin: origin.trim(),
          shelf_life: shelfLife.trim(),
          storage_note: storageNote.trim(),
          badge_text: badgeText.trim(),
          image_urls: imageUrls,
          is_featured: isFeatured,
          is_active: isActive,
          sort_order: Math.max(0, Math.min(10000, Number.parseInt(sortOrder, 10) || 1)),
          variants: parsedVariants,
        },
        initialVariants
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu sản phẩm.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#43302E]/45 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="bg-white border border-[#43302E] rounded-[6px] w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#43302E]/15 bg-[#FAF9F7] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="product-modal-title" className="text-base sm:text-lg font-extrabold text-[#43302E]">
              {initialProduct ? `Cập nhật sản phẩm: ${initialProduct.name}` : 'Thêm sản phẩm mới'}
            </h2>
            <p className="text-xs text-[#755E5B]">
              Cập nhật danh mục, thông tin chi tiết, hình ảnh và các phân loại giá bán.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            className="w-8 h-8 inline-flex items-center justify-center text-[#755E5B] hover:text-[#43302E] rounded-[4px]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#DC2626]/40 rounded-[4px] text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}

          {/* Section 1: Basic Info + Category */}
          <section className="space-y-4">
            <h3 className="text-sm font-extrabold text-[#43302E] pb-1.5 border-b border-[#43302E]/12">
              1. Thông tin sản phẩm &amp; Danh mục
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="prod-name" className="block text-xs font-bold text-[#43302E] mb-1">
                  Tên sản phẩm <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  maxLength={180}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ví dụ: Bánh quy bơ phô mai muối biển..."
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="prod-category" className="text-xs font-bold text-[#43302E]">
                    Danh mục <span className="text-[#DC2626]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowQuickCat((prev) => !prev)}
                    className="text-[11px] font-bold text-[#43302E] underline underline-offset-2"
                  >
                    {showQuickCat ? 'Đóng' : '+ Tạo danh mục nhanh'}
                  </button>
                </div>

                {showQuickCat ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={quickCatName}
                      onChange={(e) => setQuickCatName(e.target.value)}
                      placeholder="Tên danh mục mới..."
                      maxLength={100}
                      className="flex-1 h-10 px-3 bg-white border border-[#43302E] rounded-[4px] text-sm text-[#43302E]"
                    />
                    <button
                      type="button"
                      onClick={handleQuickCreateCategory}
                      disabled={creatingQuickCat || !quickCatName.trim()}
                      className="h-10 px-3 bg-[#43302E] text-white rounded-[4px] text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
                    >
                      {creatingQuickCat ? 'Đang tạo...' : 'Tạo'}
                    </button>
                  </div>
                ) : (
                  <select
                    id="prod-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    required
                    className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                  >
                    {categories.length === 0 && <option value="">Chưa có danh mục</option>}
                    {categories.map((cat) => (
                      <option key={cat.category_id} value={cat.category_id}>
                        {cat.name} {!cat.is_active ? '(Đang ẩn)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label htmlFor="prod-brand" className="block text-xs font-bold text-[#43302E] mb-1">
                  Thương hiệu / Nhà sản xuất
                </label>
                <input
                  id="prod-brand"
                  type="text"
                  maxLength={120}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Ví dụ: Royce', Tokyo Milk Cheese..."
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div>
                <label htmlFor="prod-origin" className="block text-xs font-bold text-[#43302E] mb-1">
                  Xuất xứ
                </label>
                <input
                  id="prod-origin"
                  type="text"
                  maxLength={120}
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Nội địa Trung / Nhật Bản..."
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="prod-badge" className="block text-xs font-bold text-[#43302E] mb-1">
                    Nhãn nổi bật
                  </label>
                  <input
                    id="prod-badge"
                    type="text"
                    maxLength={60}
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    placeholder="Bán chạy / Mới"
                    className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sort" className="block text-xs font-bold text-[#43302E] mb-1">
                    Thứ tự
                  </label>
                  <input
                    id="prod-sort"
                    type="number"
                    min={0}
                    max={10000}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] price-num focus:outline-none focus:border-[#43302E]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prod-shelf" className="block text-xs font-bold text-[#43302E] mb-1">
                  Hạn sử dụng
                </label>
                <input
                  id="prod-shelf"
                  type="text"
                  maxLength={120}
                  value={shelfLife}
                  onChange={(e) => setShelfLife(e.target.value)}
                  placeholder="Ví dụ: 3–6 tháng kể từ NSX"
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div>
                <label htmlFor="prod-storage" className="block text-xs font-bold text-[#43302E] mb-1">
                  Bảo quản
                </label>
                <input
                  id="prod-storage"
                  type="text"
                  maxLength={300}
                  value={storageNote}
                  onChange={(e) => setStorageNote(e.target.value)}
                  placeholder="Nơi khô ráo, thoáng mát..."
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prod-short-desc" className="block text-xs font-bold text-[#43302E] mb-1">
                  Mô tả ngắn
                </label>
                <input
                  id="prod-short-desc"
                  type="text"
                  maxLength={500}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="1–2 câu tóm tắt hương vị nổi bật..."
                  className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prod-desc" className="block text-xs font-bold text-[#43302E] mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  maxLength={2000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Mô tả chi tiết kết cấu, hương vị, quy cách đóng gói..."
                  className="w-full px-3 py-2 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
              </div>
            </div>

            {/* Collections & Visibility Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <span className="block text-xs font-bold text-[#43302E] mb-1.5">
                  Gắn vào Bộ sưu tập
                </span>
                <div className="flex flex-wrap gap-2">
                  {DEMO_COLLECTIONS.map((col) => {
                    const checked = collectionIds.includes(col.collection_id);
                    return (
                      <label
                        key={col.collection_id}
                        className={`px-2.5 py-1.5 rounded-[4px] border text-xs font-medium cursor-pointer select-none inline-flex items-center gap-1.5 ${
                          checked
                            ? 'bg-[#FFF1B5] border-[#43302E] text-[#43302E] font-semibold'
                            : 'bg-[#FAF9F7] border-[#43302E]/20 text-[#755E5B]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCollection(col.collection_id)}
                          className="w-3.5 h-3.5 accent-[#43302E]"
                        />
                        <span>{col.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 self-end">
                <label className="h-10 px-3 bg-[#FAF9F7] border border-[#43302E]/20 rounded-[4px] flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-[#43302E]"
                  />
                  <span className="text-xs font-semibold text-[#43302E]">Hiển thị bán trên web</span>
                </label>

                <label className="h-10 px-3 bg-[#FAF9F7] border border-[#43302E]/20 rounded-[4px] flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 accent-[#43302E]"
                  />
                  <span className="text-xs font-semibold text-[#43302E]">Món ngon nổi bật</span>
                </label>
              </div>
            </div>
          </section>

          {/* Section 2: Product Images */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#43302E]/12">
              <h3 className="text-sm font-extrabold text-[#43302E]">
                2. Hình ảnh sản phẩm ({imageUrls.length}/10)
              </h3>
              <span className="text-[11px] text-[#755E5B]">Ảnh đầu tiên là ảnh bìa</span>
            </div>

            {imageUrls.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {imageUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className={`border rounded-[4px] p-1.5 bg-[#FAF9F7] flex flex-col gap-1.5 ${
                      idx === 0 ? 'border-[#43302E]' : 'border-[#43302E]/20'
                    }`}
                  >
                    <div className="aspect-square w-full rounded-[3px] overflow-hidden bg-white border border-[#43302E]/10 relative">
                      <ProductImage src={url} alt={`Ảnh ${idx + 1}`} />
                      {idx === 0 && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#FFF1B5] border border-[#43302E]/30 rounded-[2px] text-[10px] font-bold text-[#43302E]">
                          Ảnh bìa
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, 'left')}
                          disabled={idx === 0}
                          aria-label="Chuyển sang trái"
                          className="w-6 h-6 inline-flex items-center justify-center rounded-[3px] hover:bg-white disabled:opacity-30 text-[#43302E]"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, 'right')}
                          disabled={idx === imageUrls.length - 1}
                          aria-label="Chuyển sang phải"
                          className="w-6 h-6 inline-flex items-center justify-center rounded-[3px] hover:bg-white disabled:opacity-30 text-[#43302E]"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleMoveImage(idx, 'cover')}
                            title="Đặt làm ảnh bìa"
                            aria-label="Đặt làm ảnh bìa"
                            className="w-6 h-6 inline-flex items-center justify-center rounded-[3px] hover:bg-[#FFF1B5] text-[#43302E]"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        aria-label="Xóa ảnh"
                        className="w-6 h-6 inline-flex items-center justify-center rounded-[3px] hover:bg-[#FEF2F2] text-[#B42318]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Add Image Controls: Upload + Paste URL + Sample Picker */}
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex gap-2">
                <input
                  type="url"
                  value={newImageUrl}
                  onChange={(e) => setNewImageUrl(e.target.value)}
                  placeholder="Dán link ảnh (https://... hoặc /api/...)"
                  className="flex-1 h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
                />
                <button
                  type="button"
                  onClick={() => handleAddImageUrl()}
                  disabled={!newImageUrl.trim()}
                  className="h-10 px-3.5 bg-white border border-[#43302E]/30 hover:border-[#43302E] text-[#43302E] rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <ImagePlus className="w-4 h-4" />
                  <span>Thêm link</span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage || imageUrls.length >= 10}
                  className="h-10 px-3.5 bg-[#C1DBE8]/60 hover:bg-[#C1DBE8] border border-[#43302E]/25 text-[#43302E] rounded-[4px] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                >
                  {uploadingImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>{uploadingImage ? 'Đang tải...' : 'Tải ảnh từ máy'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowPresetPicker((prev) => !prev)}
                  className="h-10 px-3 bg-[#FAF9F7] hover:bg-[#FFF1B5]/60 border border-[#43302E]/20 text-[#43302E] rounded-[4px] text-xs font-semibold whitespace-nowrap"
                >
                  {showPresetPicker ? 'Ẩn ảnh mẫu' : 'Ảnh mẫu có sẵn'}
                </button>
              </div>
            </div>

            {showPresetPicker && (
              <div className="p-3 bg-[#FAF9F7] border border-[#43302E]/20 rounded-[4px] grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {EMLEE_PRESET_IMAGES.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => handleAddImageUrl(preset.url)}
                    className="text-left group border border-[#43302E]/15 hover:border-[#43302E] bg-white rounded-[4px] p-1 transition-colors"
                  >
                    <div className="aspect-square rounded-[2px] overflow-hidden mb-1">
                      <ProductImage src={preset.url} alt={preset.label} />
                    </div>
                    <span className="block text-[10px] font-semibold text-[#43302E] truncate">
                      + {preset.label}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Section 3: Variants & Pricing */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#43302E]/12">
              <h3 className="text-sm font-extrabold text-[#43302E]">
                3. Phân loại &amp; Giá bán ({variants.length})
              </h3>
              <button
                type="button"
                onClick={handleAddVariantRow}
                className="h-8 px-3 bg-[#FFF1B5] hover:bg-[#F6F0A3] border border-[#43302E]/30 rounded-[4px] text-xs font-bold text-[#43302E] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm phân loại</span>
              </button>
            </div>

            <div className="space-y-3">
              {variants.map((v, idx) => (
                <div
                  key={v.localKey}
                  className="p-3.5 border border-[#43302E]/20 rounded-[4px] bg-[#FAF9F7] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-extrabold text-[#43302E] price-num">
                        Phân loại #{idx + 1}
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#43302E] cursor-pointer">
                        <input
                          type="radio"
                          name="default-variant"
                          checked={v.is_default}
                          onChange={() => handleVariantChange(v.localKey, 'is_default', true)}
                          className="accent-[#43302E]"
                        />
                        <span>Mặc định</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#43302E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={v.in_stock}
                          onChange={(e) =>
                            handleVariantChange(v.localKey, 'in_stock', e.target.checked)
                          }
                          className="accent-[#43302E]"
                        />
                        <span>Còn hàng</span>
                      </label>
                    </div>

                    {variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveVariantRow(v.localKey)}
                        className="text-xs font-semibold text-[#B42318] hover:underline inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa phân loại</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Tên phân loại <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={v.variant_name}
                        onChange={(e) =>
                          handleVariantChange(v.localKey, 'variant_name', e.target.value)
                        }
                        placeholder="Ví dụ: Hộp 20 viên · Vị Matcha"
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Giá bán (VNĐ) <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="number"
                        required
                        min={1000}
                        max={1000000000}
                        step={1000}
                        value={v.price_vnd}
                        onChange={(e) =>
                          handleVariantChange(v.localKey, 'price_vnd', e.target.value)
                        }
                        placeholder="285000"
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] price-num"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Giá gốc trước giảm (nếu có)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={1000000000}
                        step={1000}
                        value={v.compare_at_price_vnd}
                        onChange={(e) =>
                          handleVariantChange(
                            v.localKey,
                            'compare_at_price_vnd',
                            e.target.value
                          )
                        }
                        placeholder="320000"
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] price-num"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Hương vị
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={v.flavor}
                        onChange={(e) =>
                          handleVariantChange(v.localKey, 'flavor', e.target.value)
                        }
                        placeholder="Matcha / Phô mai..."
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-xs text-[#43302E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Trọng lượng / Quy cách
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={v.weight_or_pack}
                        onChange={(e) =>
                          handleVariantChange(v.localKey, 'weight_or_pack', e.target.value)
                        }
                        placeholder="Hộp 20 viên / Gói 150g"
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-xs text-[#43302E]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Mã SKU
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={v.sku}
                        onChange={(e) =>
                          handleVariantChange(v.localKey, 'sku', e.target.value)
                        }
                        placeholder="Tự động nếu để trống"
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-xs text-[#43302E] price-num"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#755E5B] mb-1">
                        Ảnh hiển thị khi chọn phân loại
                      </label>
                      <select
                        value={v.image_index}
                        onChange={(e) =>
                          handleVariantChange(
                            v.localKey,
                            'image_index',
                            Number.parseInt(e.target.value, 10)
                          )
                        }
                        className="w-full h-9 px-2.5 bg-white border border-[#43302E]/25 rounded-[4px] text-xs text-[#43302E]"
                      >
                        <option value={-1}>Theo ảnh bìa</option>
                        {imageUrls.map((_, imgIdx) => (
                          <option key={imgIdx} value={imgIdx}>
                            Ảnh #{imgIdx + 1} {imgIdx === 0 ? '(Ảnh bìa)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Modal Footer */}
          <div className="pt-4 border-t border-[#43302E]/15 flex items-center justify-end gap-3 sticky bottom-0 bg-white pb-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-10 px-4 bg-white border border-[#43302E]/25 hover:border-[#43302E] rounded-[4px] text-sm font-semibold text-[#43302E]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="h-10 px-5 bg-[#43302E] hover:bg-[#2E201F] text-white rounded-[4px] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{initialProduct ? 'Lưu cập nhật sản phẩm' : 'Đăng sản phẩm'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
