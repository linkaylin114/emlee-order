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
  onOpenProduct: (product: CatalogProduct) => void;
}

export function HeroBanner({
  collageProducts,
  onExploreCatalog,
  onOpenProduct,
}: HeroBannerProps) {
  const snackA = collageProducts[0];
  const snackB = collageProducts[1];
  const snackC = collageProducts[2];

  return (
    <section id="top" className="relative overflow-hidden border-b border-[#902E25]/15">
      <div className="hero-paper relative">
        <div className="hero-paper-decoration" aria-hidden="true">
          <span className="hero-stitch hero-stitch-left" />
          <span className="hero-stitch hero-stitch-right" />
          <span className="hero-paper-dot hero-paper-dot-pink" />
          <span className="hero-paper-dot hero-paper-dot-blue" />
          <span className="hero-paper-dot hero-paper-dot-gold" />
          <StarSticker fill="#F5B6C4" className="hero-sticker hero-sticker-late hero-paper-sparkle" />
        </div>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20 relative">
          {/* Desktop Left Flank Stickers & Mini Candy Stamp */}
          <div
            className="hidden lg:flex flex-col items-center gap-5 absolute left-4 lg:left-8 top-12 lg:top-16 z-10 pointer-events-none"
            aria-hidden="false"
          >
            <div className="relative -rotate-12 -translate-x-1">
              <CandySticker className="hero-sticker w-14 h-10 lg:w-16 lg:h-12 drop-shadow-[0_2px_0_rgba(125,43,37,0.12)]" />
              <StarSticker
                fill="#F5B6C4"
                className="hero-sticker hero-sticker-spark w-5 h-5 absolute -top-3 -right-3 rotate-12"
              />
            </div>

            {snackB && (
              <button
                type="button"
                onClick={() => onOpenProduct(snackB)}
                aria-label={`Xem nhanh ${snackB.name}`}
                title={snackB.name}
                className="pointer-events-auto group hero-hover-frame relative mt-3 -rotate-[7deg] hover:rotate-[-2deg] hover:scale-105 transition-transform duration-200 bg-[#FAF3E7] p-1.5 pb-4 rounded-[3px] border border-[#902E25]/20 shadow-sm focus-visible:outline-2 focus-visible:outline-[#902E25]"
              >
                {/* Cute butter-yellow masking tape strip */}
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-10 h-3.5 bg-[#F5B6C4]/95 border border-[#902E25]/15 rotate-2"
                />
                <div className="w-29 h-29 xl:w-34 xl:h-34 overflow-hidden rounded-[2px] bg-[#FCF0E4]">
                  <ProductImage
                    src={snackB.images[0]?.url}
                    alt={snackB.name}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="block mt-1.5 text-[10px] font-bold text-[#902E25] max-w-29 xl:max-w-34 truncate text-center">
                  {snackB.brand}
                </span>
              </button>
            )}

            <div className="flex items-center gap-3 mt-1 translate-x-3">
              <CookieSticker className="hero-sticker hero-sticker-late w-11 h-11 rotate-12 drop-shadow-[0_2px_0_rgba(125,43,37,0.12)]" />
              <AsteriskFlowerSticker color="#85ACCF" className="hero-sticker hero-sticker-spark w-6 h-6 -rotate-12" />
            </div>
          </div>

          {/* Desktop Right Flank Stickers & Mini Candy Stamp */}
          <div
            className="hidden lg:flex flex-col items-center gap-5 absolute right-4 lg:right-8 top-14 lg:top-16 z-10 pointer-events-none"
            aria-hidden="false"
          >
            <div className="flex items-center gap-2 rotate-6">
              <HeartSticker fill="#F5B6C4" className="hero-sticker hero-sticker-late w-6 h-6 -rotate-12" />
              <ChocolateSticker className="hero-sticker hero-sticker-late w-11 h-12 lg:w-12 lg:h-14 drop-shadow-[0_2px_0_rgba(125,43,37,0.12)]" />
            </div>

            {snackC && (
              <button
                type="button"
                onClick={() => onOpenProduct(snackC)}
                aria-label={`Xem nhanh ${snackC.name}`}
                title={snackC.name}
                className="pointer-events-auto group hero-hover-frame relative mt-2 rotate-[6deg] hover:rotate-[2deg] hover:scale-105 transition-transform duration-200 bg-[#F7E2B0] p-1.5 pb-4 rounded-[3px] border border-[#902E25]/20 shadow-sm focus-visible:outline-2 focus-visible:outline-[#902E25]"
              >
                <div className="w-29 h-29 xl:w-34 xl:h-34 overflow-hidden rounded-[2px] bg-[#FAF3E7]">
                  <ProductImage
                    src={snackC.images[0]?.url}
                    alt={snackC.name}
                    loading="eager"
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="block mt-1.5 text-[10px] font-bold text-[#902E25] max-w-29 xl:max-w-34 truncate text-center">
                  {snackC.brand}
                </span>
                <SafetyPinSticker className="hero-sticker hero-sticker-late w-7 h-7 absolute -bottom-3 -right-3 rotate-12 pointer-events-none" />
              </button>
            )}

            <div className="flex items-center gap-2.5 mt-1 -translate-x-2">
              <StarSticker fill="#B5D1EE" className="hero-sticker hero-sticker-spark w-6 h-6 -rotate-6" />
              <CandySticker className="hero-sticker w-12 h-9 rotate-[16deg] drop-shadow-[0_2px_0_rgba(125,43,37,0.12)]" />
            </div>
          </div>

          {/* CENTERPIECE: Scrapbook Cover Typography Stack (Directly Inspired by Reference) */}
          <div className="relative z-20 max-w-2xl mx-auto text-center">
            {/* Top Row: Tilted Dusty-Blue Year Oval + Compact Pinned Candy Stamp */}
            <div className="relative inline-flex items-center justify-center gap-5 sm:gap-10 mb-2 sm:mb-3">
              {/* Tilted Dusty Blue Oval Stamp ("2027") */}
              <div className="hero-sticker relative -rotate-[9deg] bg-[#5278A6] text-white rounded-full px-5 py-1.5 sm:px-7 sm:py-2 shadow-[0_2px_0_rgba(125,43,37,0.1)]">
                <span className="text-base sm:text-xl font-extrabold tracking-wide price-num">
                  Tết 2027
                </span>
                <StarSticker
                  fill="#F5B6C4"
                  className="hero-sticker hero-sticker-spark w-5 h-5 absolute -top-2.5 -left-2.5 rotate-12"
                />
              </div>

              {/* Compact Tilted Blue-Framed Photo Stamp with Safety Pin (like top-right of reference cover) */}
              {snackA ? (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackA)}
                  aria-label={`Xem nhanh ${snackA.name}`}
                  title={snackA.name}
                  className="group hero-hover-frame relative rotate-[5deg] hover:rotate-[1deg] hover:scale-105 transition-transform duration-200 bg-[#902E25] p-1.5 sm:p-2 rounded-[3px] shadow-sm focus-visible:outline-2 focus-visible:outline-[#902E25]"
                >
                  <SafetyPinSticker className="hero-sticker hero-sticker-late w-7 h-7 sm:w-8 sm:h-8 absolute -top-3.5 -left-3.5 -rotate-12 pointer-events-none" />
                  <div className="w-20 h-20 sm:w-25 sm:h-25 xl:w-28 xl:h-28 overflow-hidden rounded-[2px] bg-[#FAF3E7]">
                    <ProductImage
                      src={snackA.images[0]?.url}
                      alt={snackA.name}
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              ) : (
                <span aria-hidden="true" className="w-23 h-23 sm:w-29 sm:h-29 xl:w-32 xl:h-32" />
              )}
            </div>

            {/* Dominant Centered Pacifico Hero Headline */}
            <h1 className="font-script text-[#902E25] headline-balance drop-shadow-[0_2px_0_rgba(250,239,223,0.92)]">
              <span className="block text-[1.95rem] sm:text-[2.75rem] lg:text-[3.2rem] leading-[1.32]">
                Tết thảnh thơi,
              </span>
              <span className="inline-block mt-1 text-[2.35rem] sm:text-[3.5rem] lg:text-[4.15rem] leading-[1.3] hero-title-highlight px-2.5">
                ăn chơi tới bến!
              </span>
            </h1>

            {/* Tilted Butter-Yellow Oval Name Stamp with 6-Petal Asterisk Flower */}
            <div className="mt-4 sm:mt-5 inline-flex items-center justify-center relative">
              <AsteriskFlowerSticker
                color="#85ACCF"
                className="hero-sticker hero-sticker-spark w-7 h-7 sm:w-9 sm:h-9 -mr-3 -mt-5 relative z-20 -rotate-12 shrink-0"
              />
              <div className="relative z-10 rotate-[2deg] bg-[#F5B6C4] text-[#902E25] rounded-full px-6 py-2 sm:px-8 sm:py-2.5 shadow-[0_2px_0_rgba(125,43,37,0.08)]">
                <span className="text-xs sm:text-sm font-bold tracking-wide">
                  emlee order · bánh kẹo & socola nội địa Trung
                </span>
              </div>
              <HeartSticker
                fill="#B5D1EE"
                className="hero-sticker hero-sticker-late w-5 h-5 sm:w-6 sm:h-6 -ml-2 mt-5 relative z-20 rotate-12 shrink-0"
              />
            </div>

            {/* Mobile-only playful sticker & mini-candy strip (so mobile never looks bare or crowded) */}
            <div className="lg:hidden mt-5 flex items-center justify-center gap-3.5">
              <CandySticker className="hero-sticker w-11 h-8 -rotate-12" />
              {snackB && (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackB)}
                  aria-label={`Xem nhanh ${snackB.name}`}
                  className="hero-hover-frame -rotate-6 bg-[#FAF3E7] p-1 rounded-[3px] border border-[#902E25]/20 shadow-xs"
                >
                  <div className="w-15 h-15 overflow-hidden rounded-[2px]">
                    <ProductImage
                      src={snackB.images[0]?.url}
                      alt={snackB.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              )}
              <CookieSticker className="hero-sticker hero-sticker-late w-9 h-9 rotate-6" />
              {snackC && (
                <button
                  type="button"
                  onClick={() => onOpenProduct(snackC)}
                  aria-label={`Xem nhanh ${snackC.name}`}
                  className="hero-hover-frame rotate-6 bg-[#F5B6C4] p-1 rounded-[3px] border border-[#902E25]/20 shadow-xs"
                >
                  <div className="w-15 h-15 overflow-hidden rounded-[2px]">
                    <ProductImage
                      src={snackC.images[0]?.url}
                      alt={snackC.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </button>
              )}
              <ChocolateSticker className="hero-sticker hero-sticker-late w-8 h-10 rotate-12" />
            </div>

            {/* High-Contrast Warm Cream Paper Note Card for Subtext & Primary CTAs */}
            <div className="hero-hover-frame mt-6 sm:mt-8 bg-[#FAF3E7]/95 border border-[#902E25]/15 rounded-[6px] px-5 py-5 sm:px-8 sm:py-6 max-w-xl mx-auto shadow-[0_3px_0_rgba(125,43,37,0.06)]">
              <p className="text-[14.5px] sm:text-[15.5px] leading-[1.7] text-[#902E25]/90">
                Tết có thể thiếu người yêu, chứ bánh kẹo thì nhất định không được thiếu. Ghé Emlee
                sắm chút đồ ngon, ăn Tết cho trọn vị nha!
              </p>

              {/* CTA Row */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5 sm:gap-5">
                <button
                  type="button"
                  onClick={onExploreCatalog}
                  className="inline-flex items-center gap-2.5 h-11 sm:h-12 px-6 bg-[#902E25] text-[#FAF3E7] hover:bg-[#57201E] rounded-[4px] text-sm sm:text-[15px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]"
                >
                  <span>Đi sắm Tết thôi!</span>
                  <ArrowRight className="w-4 h-4" />
                </button>


              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hero divider band */}
      <div className="bg-[#F7E2B0] border-t border-[#902E25]/15 py-3 px-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs sm:text-[13px] font-semibold text-[#902E25]">
          <span className="whitespace-nowrap">Khách đến chơi nhà</span>
          <span aria-hidden="true" className="text-[#5278A6] text-base leading-none">✳</span>
          <span className="whitespace-nowrap">Không trà cũng bánh</span>
        </div>
      </div>
    </section>
  );
}
