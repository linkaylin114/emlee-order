import { ArrowUpRight } from 'lucide-react';
import type { CatalogMeta, SiteSettings } from '../types/catalog';
import {
  AsteriskFlowerSticker,
  SafetyPinSticker,
  ScrapbookHeading,
  StarSticker,
} from './ScrapbookMotifs';

interface FooterProps {
  settings: SiteSettings;
  meta: CatalogMeta;
  onOpenAdmin?: () => void;
}

const TICKET_STYLES = [
  {
    bg: 'bg-[#F5B6C4]',
    border: 'border-[#902E25]/25',
    text: 'text-[#902E25]',
    stubText: 'text-[#902E25]',
    divider: 'border-[#902E25]/55',
    asteriskColor: '#902E25',
    tilt: '-rotate-[2deg] sm:-rotate-[2.2deg] sm:-translate-x-2 lg:-rotate-[1.5deg] lg:translate-x-0 lg:-translate-y-1',
  },
  {
    bg: 'bg-[#FAF3E7]',
    border: 'border-[#902E25]/20',
    text: 'text-[#902E25]',
    stubText: 'text-[#902E25]',
    divider: 'border-[#902E25]/55',
    asteriskColor: '#5278A6',
    tilt: 'rotate-[1.8deg] sm:rotate-[2deg] sm:translate-x-2 lg:rotate-[1.4deg] lg:translate-x-0 lg:translate-y-1',
  },
  {
    bg: 'bg-[#F7E2B0]',
    border: 'border-[#902E25]/25',
    text: 'text-[#902E25]',
    stubText: 'text-[#902E25]',
    divider: 'border-[#902E25]/55',
    asteriskColor: '#5278A6',
    tilt: '-rotate-[1.5deg] sm:-rotate-[1.8deg] sm:translate-x-3 lg:-rotate-[1.2deg] lg:translate-x-0 lg:-translate-y-1',
  },
  {
    bg: 'bg-[#902E25]',
    border: 'border-[#902E25]',
    text: 'text-[#FAF3E7]',
    stubText: 'text-[#F5B6C4]',
    divider: 'border-[#F5B6C4]/45',
    asteriskColor: '#F5B6C4',
    tilt: 'rotate-[0.8deg] sm:rotate-[1deg] sm:-translate-x-1 lg:rotate-[1.4deg] lg:translate-x-0 lg:translate-y-1',
  },
];

export function Footer({ settings, meta, onOpenAdmin }: FooterProps) {
  const zaloNumber = settings.contact_zalo.replace(/[^0-9]/g, '');
  const orderSteps = [
    { num: '01', label: 'CHỌN MÓN', text: 'Lượn một vòng nhà Emlee, chọn món ưng ý, đúng vị, đúng size rồi bỏ giỏ thôi!' },
    { num: '02', label: 'BỎ GIỎ', text: 'Check lại giỏ hàng, thêm bớt số lượng và để lại lời nhắn nếu cần nha.' },
    { num: '03', label: 'GỬI ĐƠN', text: 'Điền thông tin, bấm gửi đơn. Nhớ copy đơn nhắn Emlee để chốt nhanh gọn lẹ nhé!' },
    { num: '04', label: 'NHẬN BÁNH', text: <>Emlee xác nhận đơn, hàng về là báo ngay. Chờ đồ ngon khoảng <strong>10–15 ngày</strong> nha!</> },
  ];

  return (
    <footer className="mt-8">
      {/* Boarding-Pass / Ticket Order Guide: Horizontal on Desktop, Stacked Vertical on Mobile */}
      <section
        id="order-guide"
        className="bg-[#B5D1EE] border-t border-[#902E25]/15 py-12 sm:py-16 relative overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          {/* Centered Section Header */}
          <div className="text-center mb-9 sm:mb-12 relative z-10">
            <h2 className="font-script text-[1.95rem] sm:text-[2.55rem] leading-[1.35] text-[#902E25] headline-balance">
              Cách gom đồ ngon
            </h2>
            <p className="mt-2 text-xs sm:text-sm font-medium text-[#902E25]/85 max-w-md mx-auto leading-relaxed">
              Đặt nhanh trong 1 phút ngay trên web · Hàng về sau 10–15 ngày.
            </p>
          </div>

          {/* Responsive Ticket Container (Vertical Stack < lg, Horizontal Row lg+) */}
          <div className="relative max-w-xl lg:max-w-none mx-auto">
            {/* Mobile / Tablet Vertical Dashed Trail */}
            <svg
              viewBox="0 0 560 520"
              fill="none"
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute -inset-x-10 -inset-y-8 w-[calc(100%+5rem)] h-[calc(100%+4rem)] text-[#FAF3E7]/90"
            >
              <path
                d="M20 20 C 120 120, 460 10, 480 120 C 500 230, 40 180, 60 295 C 80 410, 500 330, 510 440 C 515 490, 420 510, 340 505"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeDasharray="7 8"
                strokeLinecap="round"
              />
            </svg>

            {/* Desktop Horizontal Dashed Trail Behind Row */}
            <svg
              viewBox="0 0 1200 180"
              fill="none"
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute -inset-x-8 top-1/2 -translate-y-1/2 w-[calc(100%+4rem)] h-44 text-[#FAF3E7]/90"
            >
              <path
                d="M15 95 C 140 20, 290 165, 430 85 C 570 5, 720 170, 860 88 C 980 20, 1100 135, 1185 80"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeDasharray="7 8"
                strokeLinecap="round"
              />
            </svg>

            <div className="relative z-10 flex flex-col gap-5 sm:gap-6 lg:grid lg:grid-cols-4 lg:gap-5 lg:items-stretch">
              {orderSteps.map((step, idx) => {
                const style = TICKET_STYLES[idx % TICKET_STYLES.length];
                return (
                  <div
                    key={step.num}
                    className={`${style.bg} ${style.border} ${style.tilt} transition-transform duration-200 hover:rotate-0 hover:translate-y-0 rounded-[10px] border px-5 py-4 shadow-[0_3px_0_rgba(125,43,37,0.08)] flex flex-col`}
                  >
                    {/* Top Ticket Stub Row: BƯỚC XX  ✳  TÊN BƯỚC */}
                    <div
                      className={`flex items-center justify-between gap-2 pb-2 border-b ${style.divider} ${style.stubText} text-xs font-bold tracking-[0.06em]`}
                    >
                      <span className="price-num whitespace-nowrap">BƯỚC {step.num}</span>
                      <AsteriskFlowerSticker
                        color={style.asteriskColor}
                        className="w-4 h-4 shrink-0"
                      />
                      <span className="whitespace-nowrap">{step.label}</span>
                    </div>

                    {/* Ticket Main Content Row with Bottom Hairline Rule */}
                    <div className={`flex-1 pt-3 pb-2.5 border-b ${style.divider} flex items-start`}>
                      <p className={`text-[13.5px] sm:text-sm font-medium leading-relaxed ${style.text}`}>
                        {step.text}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Scrapbook Striped Backdrop framing Contact Card */}
      <div className="emlee-stripes-band border-t border-[#902E25]/15 py-10 sm:py-14">

        {/* Sheet 2: Scrapbook Contact Card (Directly inspired by "Contact" block in reference) */}
        <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-[#FAF3E7] border border-[#902E25]/15 rounded-[6px] p-6 sm:p-8 lg:p-10 relative overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left: Contact Heading + Clean Channels */}
              <div className="lg:col-span-7 space-y-5">
                <ScrapbookHeading as="h2" size="lg" showAsterisk="none">
                  Liên hệ Emlee
                </ScrapbookHeading>

                <dl className="space-y-3.5 text-sm pt-1">
                  <div className="flex items-center justify-between gap-4 border-b border-[#902E25]/12 pb-3">
                    <dt className="text-xs font-bold tracking-wide text-[#795149]">Facebook</dt>
                    <dd>
                      <a
                        href={settings.contact_facebook_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#902E25] hover:text-[#57201E] hover:underline underline-offset-2 transition-colors"
                      >
                        <span>{settings.contact_facebook}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#5278A6] shrink-0" />
                      </a>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-b border-[#902E25]/12 pb-3">
                    <dt className="text-xs font-bold tracking-wide text-[#795149]">
                      Group Facebook
                    </dt>
                    <dd>
                      <a
                        href={settings.contact_group_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#902E25] hover:text-[#57201E] hover:underline underline-offset-2 transition-colors"
                      >
                        <span>{settings.contact_group}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#5278A6] shrink-0" />
                      </a>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-xs font-bold tracking-wide text-[#795149]">
                      Zalo / Hotline
                    </dt>
                    <dd>
                      <a
                        href={zaloNumber ? `https://zalo.me/${zaloNumber}` : `tel:${settings.contact_phone}`}
                        target={zaloNumber ? '_blank' : undefined}
                        rel={zaloNumber ? 'noopener noreferrer' : undefined}
                        aria-label={zaloNumber ? `Mở Zalo với số ${settings.contact_zalo}` : undefined}
                        className="font-bold text-[#902E25] bg-[#F5B6C4] px-2.5 py-1 rounded-[3px] hover:underline price-num"
                      >
                        {settings.contact_zalo || settings.contact_phone}
                      </a>
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Right: Playful Scrapbook Sticker Cluster (echoing Contact card's tilted yellow/blue stamps + safety pin) */}
              <div className="lg:col-span-5 flex flex-col items-start lg:items-end justify-center">
                <div className="relative bg-[#FFF8ED] border border-[#902E25]/15 rounded-[5px] p-5 sm:p-6 w-full max-w-sm">
                  <div className="flex items-center gap-2">
                    <AsteriskFlowerSticker color="#85ACCF" className="w-7 h-7 -rotate-12 shrink-0" />
                    <div className="rotate-[2deg] bg-[#F5B6C4] text-[#902E25] rounded-full px-4 py-1.5">
                      <span className="font-script text-lg leading-none">emlee order</span>
                    </div>
                  </div>

                  <div className="mt-3.5 -rotate-1 inline-block bg-[#5278A6] text-white px-3.5 py-1.5 rounded-[3px] text-xs font-bold tracking-wide">
                    good finds for good vibes
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#795149]">
                    {settings.order_batch_note}
                  </p>

                  <div className="mt-3.5 flex items-center justify-between">
                    <span className="inline-block rotate-[2deg] bg-[#B5D1EE] text-[#902E25] rounded-full px-3.5 py-1 text-xs font-bold">
                      Cảm ơn bạn đã ghé tiệm!
                    </span>
                    <StarSticker fill="#F5B6C4" className="w-5 h-5 rotate-12" />
                  </div>

                  <SafetyPinSticker className="w-9 h-9 absolute -bottom-3.5 -right-2.5 rotate-12 pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Warm Chocolate Footer Bar */}
      <div className="bg-[#902E25] text-[#FAF3E7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#FAF3E7]/80">
          <p className="flex flex-wrap gap-x-2"><span>© {new Date().getFullYear()} Emlee Order</span><span>good finds for good vibes</span></p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {meta.isDemoData && <span>Dữ liệu mẫu kiểm tra giao diện</span>}
            {onOpenAdmin && (
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenAdmin();
                }}
                className="text-[#F5B6C4] hover:underline underline-offset-2 font-semibold"
              >
                Quản lý đơn hàng (/admin)
              </a>
            )}
          </div>
        </div>
        <div className="h-2 w-full emlee-stripes-brown-yellow" />
      </div>
    </footer>
  );
}
