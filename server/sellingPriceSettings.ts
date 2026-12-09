import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHEET_PRICE_SETTINGS, type SellingPriceSettings } from '../src/utils/sellingPriceEstimate';

const settingsPath = fileURLToPath(new URL('../.catalog-price-settings.json', import.meta.url));
type SettingKey = keyof SellingPriceSettings;

function parseSettings(input: unknown): SellingPriceSettings | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const candidate = input as Record<string, unknown>;
  const keys = Object.keys(SHEET_PRICE_SETTINGS) as SettingKey[];
  const settings = { ...SHEET_PRICE_SETTINGS };
  for (const key of keys) {
    const value = candidate[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return null;
    if (key === 'exchangeRate' ? value <= 0 : !Number.isSafeInteger(value) || value < 0) return null;
    settings[key] = value;
  }
  return settings;
}

export function getSellingPriceSettings(): SellingPriceSettings {
  try {
    const configured: unknown = JSON.parse(readFileSync(settingsPath, 'utf8'));
    const settings = parseSettings(configured);
    if (!settings) throw new Error('Saved selling price settings are invalid.');
    return settings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ...SHEET_PRICE_SETTINGS };
    throw error;
  }
}

export function saveSellingPriceSettings(input: unknown): SellingPriceSettings | null {
  const settings = parseSettings(input);
  if (!settings) return null;
  const pending = `${settingsPath}.tmp`;
  writeFileSync(pending, JSON.stringify(settings, null, 2) + '\n', { mode: 0o600 });
  renameSync(pending, settingsPath);
  return settings;
}
