// Product Master SETTINGS!B6:B10
export interface SellingPriceSettings {
  exchangeRate: number;
  shippingPerKg: number;
  profitThreshold: number;
  profitBelow: number;
  profitAtOrAbove: number;
}

export const SHEET_PRICE_SETTINGS: SellingPriceSettings = {
  exchangeRate: 4100,
  shippingPerKg: 50_000,
  profitThreshold: 50_000,
  profitBelow: 15_000,
  profitAtOrAbove: 20_000,
};

export interface PriceEstimateInputs {
  couponCny?: number;
  weightGrams?: number;
}

export function estimateSellingPrice(
  { couponCny, weightGrams }: PriceEstimateInputs,
  settings: SellingPriceSettings = SHEET_PRICE_SETTINGS,
): number | undefined {
  if (couponCny === undefined || weightGrams === undefined ||
      !Number.isFinite(couponCny) || !Number.isFinite(weightGrams) || couponCny < 0 || weightGrams <= 0) return;

  const { exchangeRate, shippingPerKg, profitThreshold, profitBelow, profitAtOrAbove } = settings;
  const itemValue = couponCny * exchangeRate;
  const shipping = weightGrams / 1000 * shippingPerKg;
  const profit = itemValue < profitThreshold ? profitBelow : profitAtOrAbove;
  const total = Math.round(itemValue + shipping + profit);
  return Number.isSafeInteger(total) ? total : undefined;
}
