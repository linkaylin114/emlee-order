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
    <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#4A2511] text-[#FDF9F0] border-t border-[#F6F0A3]/25 px-4 h-14 flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onOpenCart}
        className="w-full h-full flex items-center justify-between gap-3 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 bg-white/15 rounded-[4px] shrink-0">
            <ShoppingBag className="w-4 h-4 text-[#F6F0A3]" />
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] text-[#C6DAEC] leading-none price-num">
              {totalItems} món · Thiệt hại tạm tính
            </span>
            <span className="block text-sm font-bold text-[#FDF9F0] price-num mt-0.5">
              {formatVnd(totalPriceVnd)}
            </span>
          </div>
        </div>

        <span className="px-3.5 py-1.5 bg-[#F6F0A3] text-[#4A2511] text-xs font-bold rounded-[4px] whitespace-nowrap shrink-0">
          Mở giỏ hàng
        </span>
      </button>
    </div>
  );
}
