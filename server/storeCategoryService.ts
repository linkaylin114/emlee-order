import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STORE_CATEGORIES } from '../src/data/storeCategories';
import type { CategoryRow } from '../src/types/catalog';

const categoryPath = fileURLToPath(new URL('../.catalog-categories.json', import.meta.url));

export function getStoreCategories(): CategoryRow[] {
  try {
    return JSON.parse(readFileSync(categoryPath, 'utf8')) as CategoryRow[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return STORE_CATEGORIES;
    throw error;
  }
}

export function saveStoreCategory(id: unknown, input: unknown): boolean {
  if (!input || typeof input !== 'object') return false;
  const { name, description } = input as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 ||
      typeof description !== 'string' || description.length > 500) return false;

  const categories = getStoreCategories();
  const current = categories.find((category) => category.category_id === id);
  if (id !== undefined && !current) return false;
  const normalized = name.trim();
  if (categories.some((category) =>
    category.category_id !== id && category.name.toLocaleLowerCase('vi') === normalized.toLocaleLowerCase('vi')
  )) return false;

  const key = current?.category_id ?? `cat-${randomUUID()}`;
  const category: CategoryRow = {
    category_id: key,
    slug: current?.slug ?? key,
    name: normalized,
    description: description.trim(),
    sort_order: current?.sort_order ?? categories.length + 1,
    is_active: true,
  };
  const next = current
    ? categories.map((item) => item.category_id === key ? category : item)
    : [...categories, category];
  const pending = `${categoryPath}.tmp`;
  writeFileSync(pending, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
  renameSync(pending, categoryPath);
  return true;
}
