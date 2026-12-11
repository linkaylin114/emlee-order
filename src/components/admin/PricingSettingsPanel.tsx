import { VndInput } from './VndInput';
import { useState, type FormEvent } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { estimateSellingPrice, SHEET_PRICE_SETTINGS, type SellingPriceSettings } from '../../utils/sellingPriceEstimate';
import { formatVnd } from '../../utils/format';

const fields: readonly [keyof SellingPriceSettings, string, string][] = [
  ['exchangeRate', 'Tỷ giá (VNĐ/CNY)', 'Tiền Việt tương ứng với 1 CNY.'],
  ['shippingPerKg', 'Phí vận chuyển (VNĐ/kg)', 'Tính theo khối lượng của cả SKU.'],
  ['profitThreshold', 'Ngưỡng tiền hàng (VNĐ)', 'So với tiền hàng đã quy đổi, trước khi cộng ship và lãi.'],
  ['profitBelow', 'Lãi dưới ngưỡng (VNĐ)', 'Áp dụng khi tiền hàng thấp hơn ngưỡng.'],
  ['profitAtOrAbove', 'Lãi từ ngưỡng (VNĐ)', 'Áp dụng khi tiền hàng bằng hoặc cao hơn ngưỡng.'],
];

function toDraft(settings: SellingPriceSettings) {
  return Object.fromEntries(fields.map(([key]) => [key, String(settings[key])])) as Record<keyof SellingPriceSettings, string>;
}

export function PricingSettingsPanel({ settings, busy, onSave }: {
  settings: SellingPriceSettings;
  busy: boolean;
  onSave: (settings: SellingPriceSettings) => void;
}) {
  const [draft, setDraft] = useState(() => toDraft(settings));
  const numbers = Object.fromEntries(fields.map(([key]) => [key, Number(draft[key])])) as unknown as SellingPriceSettings;
  const preview = fields.every(([key]) => draft[key].trim() && Number(draft[key]) >= 0) && numbers.exchangeRate > 0
    ? estimateSellingPrice({ couponCny: 12.1, weightGrams: 100 }, numbers)
    : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(numbers);
  }

  return (
    <form onSubmit={submit} className="max-w-4xl space-y-4 rounded-xl border border-[#e5d7c9] bg-white p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Cấu hình giá đề xuất</h2>
        <p className="mt-1 text-sm text-[#715648]">Các mức này áp dụng cho lần tính giá tiếp theo. Giá bán đã lưu vẫn giữ nguyên.</p>
      </div>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        {fields.map(([key, label, help]) => (
          <label key={key} className="space-y-1 text-sm">
            <span className="block font-semibold">{label}</span>
            {key === 'exchangeRate'
              ? <input className="w-full rounded-lg border border-[#ddcbbd] bg-[#fffdf9] px-3 py-2" required
                  type="number" min="0.01" step="0.01" value={draft[key]}
                  onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
              : <VndInput className="w-full rounded-lg border border-[#ddcbbd] bg-[#fffdf9] px-3 py-2" required
                  value={draft[key] === '' ? undefined : Number(draft[key])}
                  onValueChange={(value) => setDraft({ ...draft, [key]: value === undefined ? '' : String(value) })} />}
            <span className="block text-xs text-[#715648]">{help}</span>
          </label>
        ))}
      </fieldset>
      <div className="rounded-lg bg-[#f8f1ea] px-3 py-2 text-sm">
        <span className="inline-flex items-center gap-1.5"><Calculator size={16} /> Ví dụ với 12,1 CNY và 100 g</span>
        {preview !== undefined && <strong className="ml-2">{formatVnd(preview)}</strong>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="rounded-lg bg-[#7b3d28] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Lưu cấu hình giá
        </button>
        <button type="button" disabled={busy} onClick={() => setDraft(toDraft(SHEET_PRICE_SETTINGS))}
          className="inline-flex items-center gap-2 rounded-lg border border-[#ddcbbd] px-3 py-2 text-sm font-semibold">
          <RotateCcw size={15} /> Điền lại mức ban đầu
        </button>
      </div>
    </form>
  );
}
