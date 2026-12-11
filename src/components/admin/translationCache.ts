// Browser-side cache of product translations (per admin browser). Saves Gemini Free tier quota
// when the same source text is translated again. Holds product text only, never customer data.

const STORAGE_KEY = 'emlee_translation_cache_v1';
const MAX_ENTRIES = 300;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface Entry { text: string; uncertain: boolean; at: number }

const kind = (key: string) => key.startsWith('variant_') ? 'variant' : key === 'description' ? 'description-tasting-v1' : key;
const entryKey = (key: string, source: string) => `${kind(key)}\u0000${source}`;

function load(): Record<string, Entry> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, Entry> : {};
  } catch {
    return {};
  }
}

export function readTranslation(key: string, source: string): Entry | undefined {
  const entry = load()[entryKey(key, source)];
  return entry && typeof entry.text === 'string' && Date.now() - entry.at < TTL_MS ? entry : undefined;
}

export function writeTranslations(items: { key: string; source: string; text: string; uncertain: boolean }[]) {
  if (!items.length) return;
  try {
    const all = load();
    const now = Date.now();
    for (const { key, source, text, uncertain } of items) all[entryKey(key, source)] = { text, uncertain, at: now };
    const newest = Object.entries(all).filter(([, entry]) => now - entry.at < TTL_MS)
      .sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_ENTRIES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(newest)));
  } catch {
    // Storage may be full or blocked; translation still works without the cache.
  }
}
