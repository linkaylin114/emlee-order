import { ArrowUpRight } from 'lucide-react';
import type { CollectionRow } from '../types/catalog';
import { AsteriskFlowerSticker } from './ScrapbookMotifs';

export type QuickShelfKey = 'all' | 'featured' | 'newest' | string;

interface CollectionsStripProps {
  collections: CollectionRow[];
  activeFilterKey: QuickShelfKey;
  onSelectShelf: (key: QuickShelfKey) => void;
}

const INDEX_LABEL_STYLES = [
  'bg-[#902E25] text-[#FAF3E7]',
  'bg-[#5278A6] text-white',
  'bg-[#B5D1EE] text-[#902E25]',
  'bg-[#F5B6C4] text-[#902E25]',
];

export function CollectionsStrip({
  collections,
  activeFilterKey,
  onSelectShelf,
}: CollectionsStripProps) {
  return (
    <section
      id="collections"
      className="bg-[#B5D1EE] border-b border-[#902E25]/15 relative"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-11">
        {/* Mixed-Font Editorial Header (Blending previous solid pastel-blue style + scrapbook touches) */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold text-[#902E25]/75">
              Gợi ý chọn nhanh theo gu
            </p>
            <h2 className="mt-1 font-script text-[1.65rem] sm:text-[2.1rem] leading-[1.35] text-[#902E25] headline-balance flex flex-wrap items-center gap-x-2">
              <span>Món ngon</span>
              <span className="highlight-butter px-1.5">không thể bỏ qua</span>
              <AsteriskFlowerSticker
                color="#FDF9F0"
                className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 rotate-12"
              />
            </h2>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              aria-pressed={activeFilterKey === 'featured'}
              onClick={() => onSelectShelf(activeFilterKey === 'featured' ? 'all' : 'featured')}
              className={`h-9 px-3.5 text-xs sm:text-[13px] font-semibold border rounded-[4px] transition-colors whitespace-nowrap shrink-0 ${
                activeFilterKey === 'featured'
                  ? 'bg-[#902E25] text-[#FAF3E7] border-[#902E25]'
                  : 'bg-[#F5B6C4] text-[#902E25] border-[#902E25]/25 hover:border-[#902E25]'
              }`}
            >
              Món ngon không thể bỏ qua
            </button>
            <button
              type="button"
              aria-pressed={activeFilterKey === 'newest'}
              onClick={() => onSelectShelf(activeFilterKey === 'newest' ? 'all' : 'newest')}
              className={`h-9 px-3.5 text-xs sm:text-[13px] font-semibold border rounded-[4px] transition-colors whitespace-nowrap shrink-0 ${
                activeFilterKey === 'newest'
                  ? 'bg-[#902E25] text-[#FAF3E7] border-[#902E25]'
                  : 'bg-[#FAF3E7] text-[#902E25] border-[#902E25]/20 hover:border-[#902E25]'
              }`}
            >
              Hàng mới lên kệ!
            </button>
          </div>
        </div>

        {/* Numbered Editorial Collection Cards (Card 1 in Butter Yellow, rest in Warm Cream) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {collections.map((col, idx) => {
            const isActive = activeFilterKey === col.collection_id;
            const numLabel = String(idx + 1).padStart(2, '0');
            const labelTone = INDEX_LABEL_STYLES[idx % INDEX_LABEL_STYLES.length];

            return (
              <button
                key={col.collection_id}
                type="button"
                onClick={() => onSelectShelf(isActive ? 'all' : col.collection_id)}
                className={`group text-left p-4 border rounded-[5px] transition-all duration-150 flex flex-col justify-between min-h-[122px] ${
                  isActive
                    ? 'bg-[#902E25] text-[#FAF3E7] border-[#902E25]'
                    : idx === 0
                      ? 'bg-[#F5B6C4] text-[#902E25] border-[#902E25]/22 hover:border-[#902E25] hover:-translate-y-0.5'
                      : 'bg-[#FAF3E7] text-[#902E25] border-[#902E25]/18 hover:border-[#902E25] hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-script text-lg leading-none price-num ${
                        isActive ? 'text-[#F5B6C4]' : 'text-[#902E25]'
                      }`}
                    >
                      {numLabel}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold tracking-wide rounded-[2px] truncate ${
                        isActive ? 'bg-[#F5B6C4] text-[#902E25]' : labelTone
                      }`}
                    >
                      {col.season_label}
                    </span>
                  </div>

                  <ArrowUpRight
                    className={`w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                      isActive ? 'text-[#F5B6C4]' : 'text-[#902E25]/60'
                    }`}
                  />
                </div>

                <div className="mt-3.5">
                  <span className="block text-sm sm:text-[15px] font-bold leading-snug">
                    {col.name}
                  </span>
                  <span
                    className={`block mt-1 text-xs line-clamp-2 leading-relaxed ${
                      isActive ? 'text-[#FAF3E7]/80' : 'text-[#902E25]/75'
                    }`}
                  >
                    {col.banner_subtitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
