import type { RefObject } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import type { CategoryRow, SortOption } from '../types/catalog';

interface CatalogToolbarProps {
  categories: CategoryRow[];
  brands: string[];
  activeCategoryId: string;
  activeBrand: string;
  hasShelfFilter: boolean;
  searchQuery: string;
  sortBy: SortOption;
  totalResults: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectCategory: (categoryId: string) => void;
  onSelectBrand: (brand: string) => void;
  onSearchChange: (value: string) => void;
  onSortChange: (sort: SortOption) => void;
  onResetFilters: () => void;
}

export function CatalogToolbar({
  categories,
  brands,
  activeCategoryId,
  activeBrand,
  hasShelfFilter,
  searchQuery,
  sortBy,
  totalResults,
  searchInputRef,
  onSelectCategory,
  onSelectBrand,
  onSearchChange,
  onSortChange,
  onResetFilters,
}: CatalogToolbarProps) {
  const hasActiveFilters =
    activeCategoryId !== 'all' ||
    activeBrand !== 'all' ||
    hasShelfFilter ||
    searchQuery.trim().length > 0 ||
    sortBy !== 'default';

  return (
    <div className="space-y-4">
      {/* Category Label + Horizontal Scrollable Categories Strip */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold tracking-wide text-[#7A5C4B]">
            Thèm gì có đó
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Danh mục sản phẩm"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategoryId === 'all'}
            onClick={() => onSelectCategory('all')}
            className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold border rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#4A2511] ${
              activeCategoryId === 'all'
                ? 'bg-[#4A2511] text-[#FDF9F0] border-[#4A2511]'
                : 'bg-[#FFFDF8] text-[#4A2511] border-[#4A2511]/20 hover:border-[#4A2511] hover:bg-[#F6F0A3]/55'
            }`}
          >
            Tất cả món ngon
          </button>

          {categories.map((category) => {
            const isSelected = activeCategoryId === category.category_id;
            return (
              <button
                key={category.category_id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCategory(category.category_id)}
                className={`min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold border rounded-[4px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#4A2511] ${
                  isSelected
                    ? 'bg-[#4A2511] text-[#FDF9F0] border-[#4A2511]'
                    : 'bg-[#FFFDF8] text-[#4A2511] border-[#4A2511]/20 hover:border-[#4A2511] hover:bg-[#F6F0A3]/55'
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search + Brand Filter + Sort Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3 pt-1">
        {/* Search Input */}
        <div className="md:col-span-5 relative">
          <Search
            className="w-4 h-4 text-[#7A5C4B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Hôm nay thèm món gì ta?"
            aria-label="Tìm kiếm sản phẩm"
            className="w-full h-11 pl-10 pr-9 bg-[#FFFDF8] border border-[#4A2511]/22 rounded-[4px] text-sm text-[#4A2511] placeholder:text-[#7A5C4B]/80 focus:outline-none focus:border-[#4A2511] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center text-[#7A5C4B] hover:text-[#4A2511]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Brand Filter */}
        <div className="md:col-span-3 relative">
          <label htmlFor="brand-filter" className="sr-only">
            Lọc theo thương hiệu
          </label>
          <select
            id="brand-filter"
            value={activeBrand}
            onChange={(e) => onSelectBrand(e.target.value)}
            className="w-full h-11 px-3.5 bg-[#FFFDF8] border border-[#4A2511]/22 rounded-[4px] text-sm text-[#4A2511] focus:outline-none focus:border-[#4A2511] transition-colors cursor-pointer"
          >
            <option value="all">Thương hiệu: Tất cả</option>
            {brands.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>
        </div>

        {/* Sort Selector */}
        <div className="md:col-span-4 flex items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor="sort-select" className="sr-only">
              Sắp xếp sản phẩm
            </label>
            <select
              id="sort-select"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="w-full h-11 px-3.5 bg-[#FFFDF8] border border-[#4A2511]/22 rounded-[4px] text-sm text-[#4A2511] focus:outline-none focus:border-[#4A2511] transition-colors cursor-pointer"
            >
              <option value="default">Sắp xếp: Gợi ý từ Emlee</option>
              <option value="newest">Hàng mới lên kệ!</option>
              <option value="price_asc">Giá: Thấp đến cao</option>
              <option value="price_desc">Giá: Cao đến thấp</option>
            </select>
          </div>
        </div>
      </div>

      {/* Subtle Summary & Reset Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px] text-[#7A5C4B] pb-2.5 border-b border-[#4A2511]/15">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#85ACCF]" aria-hidden="true" />
          <span className="price-num">
            Đang bày <strong className="font-semibold text-[#4A2511]">{totalResults}</strong> món trên kệ
          </span>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-[#4A2511] font-semibold hover:underline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xem lại tất cả</span>
          </button>
        )}
      </div>
    </div>
  );
}
