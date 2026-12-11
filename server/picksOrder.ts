import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { EditableCatalogProduct } from '../src/types/catalog';
import { catalogFilePath } from './catalogFiles';

const path = catalogFilePath('.catalog-picks-order.json');

export function readPicksOrder(): string[] {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export function savePicksOrder(value: unknown, products: EditableCatalogProduct[]): string[] | null {
  const selected = new Set(products.filter(({ product, update }) =>
    update.is_featured ?? product.is_featured).map(({ product }) => product.product_id));
  if (!Array.isArray(value) || value.length !== selected.size ||
      new Set(value).size !== selected.size || !value.every((id) => typeof id === 'string' && selected.has(id))) return null;
  writeFileSync(path + '.tmp', JSON.stringify(value), { mode: 0o600 });
  renameSync(path + '.tmp', path);
  return value;
}
