import { useState } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';

interface HeaderProps {
  announcementText: string;
  cartCount: number;
  showPicks: boolean;
  onOpenCart: () => void;
  onFocusSearch: () => void;
}

const NAV_LINKS = [
  { href: '#catalog', label: 'Món ngon không thể bỏ qua' },
  { href: '#order-guide', label: 'Cách order' },
  { href: '#contact', label: 'Liên hệ' },
];

export function Header({
  announcementText,
  cartCount,
  showPicks,
  onOpenCart,
  onFocusSearch,
}: HeaderProps) {
  const navLinks = showPicks ? [{ href: '#emlee-picks', label: 'Emlee’s Picks' }, ...NAV_LINKS] : NAV_LINKS;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      {/* Pastel Blue Announcement Bar (scrolls naturally so mobile sticky height stays slim) */}
      <div className="bg-[#F5B6C4] border-b border-[#902E25]/15 px-4 py-2 text-center">
        <p className="max-w-7xl mx-auto text-[11.5px] sm:text-xs font-medium text-[#902E25] tracking-wide leading-snug sm:truncate">
          {announcementText}
        </p>
      </div>

      {/* Warm Cream Paper Sticky Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF3E7]/95 backdrop-blur-sm border-b border-[#902E25]/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Editorial Script Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu điều hướng'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 text-[#902E25] hover:bg-[#F5B6C4]/70 rounded-[4px] transition-colors focus-visible:outline-2 focus-visible:outline-[#902E25]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <a
              href="#top"
              aria-label="Emlee Order — Trang chủ"
              className="text-xl sm:text-[23px] font-extrabold tracking-[-0.03em] text-[#902E25] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#902E25]"
            >
              emlee{' '}
              <span className="font-script text-[22px] sm:text-[25px] text-[#902E25]">
                order
              </span>
            </a>
          </div>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#902E25]"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-[#5278A6] hover:text-[#57201E] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Zone 3: Search + Cart Primary Action */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onFocusSearch();
              }}
              aria-label="Tìm kiếm sản phẩm"
              className="inline-flex items-center justify-center w-10 h-10 text-[#902E25] bg-[#FFF8ED] border border-[#902E25]/20 hover:border-[#902E25] hover:bg-[#F5B6C4]/50 rounded-[4px] transition-colors focus-visible:outline-2 focus-visible:outline-[#902E25]"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Mở giỏ hàng, hiện có ${cartCount} sản phẩm`}
              className="inline-flex items-center gap-2 h-10 px-3.5 sm:px-4 bg-[#902E25] text-[#FAF3E7] hover:bg-[#57201E] rounded-[4px] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#902E25]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              <span className="price-num font-bold text-xs bg-[#F5B6C4] text-[#902E25] px-1.5 py-0.5 rounded-[3px] min-w-[22px] text-center">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Collapsible Navigation */}
        {mobileMenuOpen && (
          <nav
            aria-label="Điều hướng điện thoại"
            className="md:hidden border-t border-[#902E25]/15 bg-[#FAF3E7] px-4 py-2"
          >
            <div className="flex flex-col divide-y divide-[#902E25]/10">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-3 text-sm font-medium text-[#902E25] hover:text-[#57201E]"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
