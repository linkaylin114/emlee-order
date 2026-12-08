import { ArrowRight } from 'lucide-react';
import type { CatalogProduct, SiteSettings } from '../types/catalog';
import { ProductImage } from './ProductImage';
import {
  AsteriskFlowerSticker,
  CandySticker,
  ChocolateSticker,
  CookieSticker,
  HeartSticker,
  SafetyPinSticker,
  StarSticker,
} from './ScrapbookMotifs';

interface HeroBannerProps {
  settings: SiteSettings;
  collageProducts: CatalogProduct[];
  onExploreCatalog: () => void;
  onSelectFeatured: () => void;
  onOpenProduct: (product: CatalogProduct) => void;
}

export function HeroBanner({
  collageProducts,
  onExploreCatalog,
  onSelectFeatured,
  onOpenProduct,
}: HeroBannerProps) {
  const snackA = collageProducts[0];
  const snackB = collageProducts[1];
  const snackC = collageProducts[2];

  return (
    <section id="top" className="relative overflow-hidden border-b border-[#4A2511]/15">
      {/* Full-bleed Broad Pastel Blue & Warm Cream Vertical Stripes (Reference Cover Backdrop) */}
      <div className="emlee-stripes-hero relative">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20 relative">
          {/* Desktop Left Flank Stickers & Mini Candy Stamp */}
          <div
            className="hidden md:flex flex-col items-center gap-5 absolute left-4 lg:left-8 top-12 lg:top-16 z-10 pointer-events-none"
            aria-hidden="false"
          >
            <div className="relative -rotate-12 -translate-x-1">
              <CandySticker className="w-14 h-10 lg:w-16 lg:h-12 drop-shadow-[0_2px_0_rgba(74,37,17,0.12)]" />
              <StarSticker
                fill="#F6F0A3"
                className="w-5 h-5 absolute -top-3 -right-3 rotate-12"
              />
            </div>

            {snackB && (
              <button
                type="button"
                onClick={() => onOpenProduct(snackB)}
                aria-label={`Xem nhanh ${snackB.name}`}
                title={snackB.name}
                className="pointer-events-auto group relative mt-3 -rotate-[7deg] hover:rotate-[-2deg] hover:scale-105 transition-transform duration-200 bg-[#FDF9F0] p-1.5 pb-4 rounded-[3px] border border-[#4A2511]/20 shadow-sm focus-visible:outline-2 focus-visible:outline-[#4A2511]"
              >
                {/* Cute butter-yellow masking tape strip */}
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-10 h-3.5 bg-[#F6F0A3]/95 border border-[#4A2511]/15 rotate-2"
                />
                <div className="w-20 h-20 lg:w-24 lg:h-24 overflow-hidden rounded-[2px] bg-[#FAF6EE]">
                  <ProductImage
                    src={snackB.images[0]?.url}
                    alt={snackB.name}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="block mt-1.5 text-[10px] font-bold text-[#4A2511] max-w-[82px] lg:max-w-[96px] truncate text-center">
                  {snackB.brand}
                </span>
              </button>
            )}

            <div className="flex items-center gap-3 mt-1 translate-x-3">
              <CookieSticker className="w-11 h-11 rotate-12 drop-shadow-[0_2px_0_rgba(74,37,17,0.12)]" />
              <AsteriskFlowerSticker color="#85ACCF" className="w-6 h-6 -rotate-12" />
            </div>
          </div>

          {/* Desktop Right Flank Stickers & Mini Candy Stamp */}
          <div
            className="hidden md:flex flex-col items-center gap-5 absolute right-4 lg:right-8 top-14 lg:top-16 z-10 pointer-events-none"
            aria-hidden="false"
          >
            <div className="flex items-center gap-2 rotate-6">
              <HeartSticker fill="#F6F0A3" className="w-6 h-6 -rotate-12" />
              <ChocolateSticker className="w-11 h-12 lg:w-12 lg:h-14 drop-shadow-[0_2px_0_rgba(74,37,17,0.12)]" />
            </div>

            {snackC && (
              <button
                type="button"
                onClick={() => onOpenProduct(snackC)}
                aria-label={`Xem nhanh ${snackC.name}`}
                title={snackC.name}
                className="pointer-events-auto group relative mt-2 rotate-[6deg] hover:rotate-[2deg] hover:scale-105 transition-transform duration-200 bg-[#F6F0A3] p-1.5 pb-4 rounded-[3px] border border-[#4A2511]/20 shadow-sm focus-visible:outline-2 focus-visible:outline-[#4A2511]"
              >
                <div className="w-20 h-20 lg:w-24 lg:h-24 overflow-hidden rounded-[2px] bg-[#FDF9F0]">
                  <ProductImage
                    src={snackC.images[0]?.url}
                    alt={snackC.name}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="block mt-1.5 text-[10px] font-bold text-[#4A2511] max-w-[82px] lg:max-w-[96px] truncate text-center">
                  {snackC.brand}
                </span>
                <SafetyPinSticker className="w-7 h-7 absolute -bottom-3 -right-3 rotate-12 pointer-events-none" />
              </button>
            )}

            <div className="flex items-center gap-2.5 mt-1 -translate-x-2">
              <StarSticker fill="#C6DAEC" className="w-6 h-6 -rotate-6" />
              <CandySticker className="w-12 h-9 rotate-[16deg] drop-shadow-[0_2px_0_rgba(74,37,17,0.12)]" />
            </div>
          </div>

          {/* CENTERPIECE: Scrapbook Cover Typography Stack (Directly Inspired by Reference) */}
          <div className="relative z-20 max-w-2xl mx-auto text-center">
            {/* Top Row: Tilted Dusty-Blue Year Oval + Compact Pinned Candy Stamp */}
            <div className="relative inline-flex items-center justify-center gap-5 sm:gap-10 mb-2 sm:mb-3">
              {/* Tilted Dusty Blue Oval Stamp ("2027") */}
              <div className="relative -rotate-[9deg] bg-[#85ACCF] text-white rounded-full px-5 py-1.5 sm:px-7 sm:py-2 shadow-[0_2px_0_rgba(74,37,17,0.1)]">
                <span className="text-base sm:text-xl font-extrabold tracking-wide price-num">
                  Tết 2027
                </span>
                <StarSticker
                  fill="#F6F0A3"
                  className="w-5 h-5 absolute -top-2.5 -left-2.5 rotate-12"
                />
              </div>

              {/* Compact Tilted Blue-Framed Photo Stamp with Safety Pin (like top-right of reference cover) */}
              {snackA && (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackA)}
                  aria-label={`Xem nhanh ${snackA.name}`}
                  title={snackA.name}
                  className="group relative rotate-[5deg] hover:rotate-[1deg] hover:scale-105 transition-transform duration-200 bg-[#3B7CB6] p-1.5 sm:p-2 rounded-[3px] shadow-sm focus-visible:outline-2 focus-visible:outline-[#4A2511]"
                >
                  <SafetyPinSticker className="w-7 h-7 sm:w-8 sm:h-8 absolute -top-3.5 -left-3.5 -rotate-12 pointer-events-none" />
                  <div className="w-16 h-16 sm:w-20 sm:h-20 overflow-hidden rounded-[2px] bg-[#FDF9F0]">
                    <ProductImage
                      src={snackA.images[0]?.url}
                      alt={snackA.name}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              )}
            </div>

            {/* Dominant Centered Pacifico Hero Headline */}
            <h1 className="font-script text-[#4A2511] headline-balance drop-shadow-[0_2px_0_rgba(253,249,240,0.92)]">
              <span className="block text-[1.95rem] sm:text-[2.75rem] lg:text-[3.2rem] leading-[1.32]">
                Tết này không lo đói,
              </span>
              <span className="inline-block mt-1 text-[2.35rem] sm:text-[3.5rem] lg:text-[4.15rem] leading-[1.3] highlight-butter px-2.5">
                đã có Emlee lo!
              </span>
            </h1>

            {/* Tilted Butter-Yellow Oval Name Stamp with 6-Petal Asterisk Flower */}
            <div className="mt-4 sm:mt-5 inline-flex items-center justify-center relative">
              <AsteriskFlowerSticker
                color="#85ACCF"
                className="w-7 h-7 sm:w-9 sm:h-9 -mr-3 -mt-5 relative z-20 -rotate-12 shrink-0"
              />
              <div className="relative z-10 rotate-[2deg] bg-[#F6F0A3] text-[#4A2511] rounded-full px-6 py-2 sm:px-8 sm:py-2.5 shadow-[0_2px_0_rgba(74,37,17,0.08)]">
                <span className="text-xs sm:text-sm font-bold tracking-wide">
                  emlee order. · bánh kẹo & socola nội địa Trung
                </span>
              </div>
              <HeartSticker
                fill="#C6DAEC"
                className="w-5 h-5 sm:w-6 sm:h-6 -ml-2 mt-5 relative z-20 rotate-12 shrink-0"
              />
            </div>

            {/* Mobile-only playful sticker & mini-candy strip (so mobile never looks bare or crowded) */}
            <div className="md:hidden mt-5 flex items-center justify-center gap-3.5">
              <CandySticker className="w-11 h-8 -rotate-12" />
              {snackB && (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackB)}
                  aria-label={`Xem nhanh ${snackB.name}`}
                  className="-rotate-6 bg-[#FDF9F0] p-1 rounded-[3px] border border-[#4A2511]/20 shadow-xs"
                >
                  <div className="w-12 h-12 overflow-hidden rounded-[2px]">
                    <ProductImage
                      src={snackB.images[0]?.url}
                      alt={snackB.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              )}
              <CookieSticker className="w-9 h-9 rotate-6" />
              {snackC && (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackC)}
                  aria-label={`Xem nhanh ${snackC.name}`}
                  className="rotate-6 bg-[#F6F0A3] p-1 rounded-[3px] border border-[#4A2511]/20 shadow-xs"
                >
                  <div className="w-12 h-12 overflow-hidden rounded-[2px]">
                    <ProductImage
                      src={snackC.images[0]?.url}
                      alt={snackC.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              )}
              <ChocolateSticker className="w-8 h-10 rotate-12" />
            </div>

            {/* High-Contrast Warm Cream Paper Note Card for Subtext & Primary CTAs */}
            <div className="mt-6 sm:mt-8 bg-[#FDF9F0]/95 border border-[#4A2511]/15 rounded-[6px] px-5 py-5 sm:px-8 sm:py-6 max-w-xl mx-auto shadow-[0_3px_0_rgba(74,37,17,0.06)]">
              <p className="text-[14.5px] sm:text-[15.5px] leading-[1.7] text-[#4A2511]/90">
                Tết có thể thiếu người yêu, chứ bánh kẹo thì nhất định không được thiếu. Ghé Emlee
                sắm chút đồ ngon, ăn Tết cho trọn vị nha!
              </p>

              {/* CTA Row */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5 sm:gap-5">
                <button
                  type="button"
                  onClick={onExploreCatalog}
                  className="inline-flex items-center gap-2.5 h-11 sm:h-12 px-6 bg-[#4A2511] text-[#FDF9F0] hover:bg-[#33180A] rounded-[4px] text-sm sm:text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4A2511]"
                >
                  <span>Đi sắm Tết thôi!</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onSelectFeatured}
                  className="text-sm font-semibold text-[#4A2511] border-b-2 border-[#85ACCF] hover:border-[#4A2511] py-1 transition-colors whitespace-nowrap shrink-0"
                >
                  Món ngon không thể bỏ qua
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Butter-Yellow Order Info Divider Band */}
      <div className="bg-[#F6F0A3] border-t border-[#4A2511]/15 py-3 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-semibold text-[#4A2511]">
          <span className="whitespace-nowrap">Order nội địa Trung tuyển chọn</span>
          <AsteriskFlowerSticker color="#85ACCF" className="w-3.5 h-3.5 shrink-0" />
          <span className="whitespace-nowrap">Hàng về sau 10–15 ngày</span>
          <AsteriskFlowerSticker color="#85ACCF" className="w-3.5 h-3.5 shrink-0 hidden sm:block" />
          <span className="hidden sm:inline whitespace-nowrap">
            Chốt đơn nhanh qua Facebook &amp; Zalo
          </span>
        </div>
      </div>
    </section>
  );
}
