import { ShoppingBag } from 'lucide-react';
import { formatVnd } from '../utils/format';

interface MobileCartBarProps {
  totalItems: number;
  totalPriceVnd: number;
  onOpenCart: () => void;
}

export function MobileCartBar({
  totalItems,
  totalPriceVnd,
  onOpenCart,
}: MobileCartBarProps) {
  if (totalItems <= 0) return null;

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#902E25] text-[#FAF3E7] border-t border-[#F5B6C4]/25 px-4 h-14 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onOpenCart}
        className="w-full h-full flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 bg-white/15 rounded-[4px] shrink-0">
            <ShoppingBag className="w-4 h-4 text-[#F5B6C4]" />
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] text-[#B5D1EE] leading-none price-num">
              {totalItems} món · Thiệt hại tạm tính
            </span>
            <span className="block text-sm font-bold text-[#FAF3E7] price-num mt-0.5">
              {formatVnd(totalPriceVnd)}
            </span>
          </div>
        </div>

        <span className="px-3.5 py-1.5 bg-[#F5B6C4] text-[#902E25] text-xs font-bold rounded-[4px] whitespace-nowrap shrink-0">
          Mở giỏ hàng
        </span>
      </button>
    </div>
  );
}
