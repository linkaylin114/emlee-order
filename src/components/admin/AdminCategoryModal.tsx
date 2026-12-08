import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type { CategoryInput, FirestoreCategoryDoc } from '../../services/firestoreCatalog';

interface AdminCategoryModalProps {
  isOpen: boolean;
  initialCategory: FirestoreCategoryDoc | null;
  nextSortOrder: number;
  onClose: () => void;
  onSave: (input: CategoryInput) => Promise<void>;
}

export function AdminCategoryModal({
  isOpen,
  initialCategory,
  nextSortOrder,
  onClose,
  onSave,
}: AdminCategoryModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState<string>('1');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (initialCategory) {
      setName(initialCategory.name);
      setDescription(initialCategory.description || '');
      setSortOrder(String(initialCategory.sort_order));
      setIsActive(initialCategory.is_active);
    } else {
      setName('');
      setDescription('');
      setSortOrder(String(nextSortOrder));
      setIsActive(true);
    }
  }, [isOpen, initialCategory, nextSortOrder]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Vui lòng nhập tên danh mục.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        category_id: initialCategory?.category_id,
        name: trimmedName,
        description: description.trim(),
        sort_order: Math.max(0, Math.min(10000, Number.parseInt(sortOrder, 10) || 1)),
        is_active: isActive,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu danh mục.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#43302E]/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
    >
      <div className="bg-white border border-[#43302E] rounded-[6px] w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#43302E]/15 bg-[#FAF9F7] flex items-center justify-between gap-3">
          <h2 id="category-modal-title" className="text-base font-extrabold text-[#43302E]">
            {initialCategory ? 'Chỉnh sửa danh mục' : 'Thêm danh mục mới'}
          </h2>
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

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-[#FEF2F2] border border-[#DC2626]/40 rounded-[4px] text-xs font-medium text-[#991B1B]">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="cat-name-input"
              className="block text-xs font-bold text-[#43302E] mb-1.5"
            >
              Tên danh mục <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="cat-name-input"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Bánh kẹo Đài Loan, Socola tươi..."
              className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
            />
          </div>

          <div>
            <label
              htmlFor="cat-desc-input"
              className="block text-xs font-bold text-[#43302E] mb-1.5"
            >
              Mô tả ngắn (tùy chọn)
            </label>
            <textarea
              id="cat-desc-input"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ghi chú ngắn về các món trong danh mục này"
              className="w-full px-3 py-2 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] focus:outline-none focus:border-[#43302E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label
                htmlFor="cat-order-input"
                className="block text-xs font-bold text-[#43302E] mb-1.5"
              >
                Thứ tự hiển thị
              </label>
              <input
                id="cat-order-input"
                type="number"
                min={0}
                max={10000}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#43302E]/25 rounded-[4px] text-sm text-[#43302E] price-num focus:outline-none focus:border-[#43302E]"
              />
            </div>

            <label className="h-10 px-3 bg-[#FAF9F7] border border-[#43302E]/20 rounded-[4px] flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#43302E]"
              />
              <span className="text-xs font-semibold text-[#43302E]">Hiển thị trên web</span>
            </label>
          </div>

          <div className="pt-2 border-t border-[#43302E]/12 flex items-center justify-end gap-2.5">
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
              disabled={submitting}
              className="h-10 px-5 bg-[#43302E] hover:bg-[#2E201F] text-white rounded-[4px] text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{initialCategory ? 'Lưu thay đổi' : 'Tạo danh mục'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
