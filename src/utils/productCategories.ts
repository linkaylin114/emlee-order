import type { ManualProductUpdate, ProductRow } from '../types/catalog';

export function productCategoryIds(product?: Pick<ProductRow, 'category_id' | 'category_ids'>, update?: ManualProductUpdate): string[] {
  if (update?.category_ids) return update.category_ids;
  if (update?.category_id !== undefined) return update.category_id ? [update.category_id] : [];
  return product?.category_ids ?? (product?.category_id ? [product.category_id] : []);
}
