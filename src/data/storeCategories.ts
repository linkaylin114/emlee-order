import type { CategoryRow, CatalogPayload } from '../types/catalog';

export const STORE_CATEGORIES: CategoryRow[] = [
  ['socola', 'Sô-cô-la'],
  ['keo', 'Kẹo'],
  ['banh-banh-quy', 'Bánh & bánh quy'],
  ['trai-cay-say', 'Trái cây sấy & ô mai'],
].map(([id, name], index) => ({
  category_id: id, slug: id, name, description: '', sort_order: index + 1, is_active: true,
}));

const selectedCategories: Record<string, string> = {
  '608689838770': 'socola',
  '803641046111': 'socola',
  '634095490481': 'keo',
  '603512568300': 'keo',
  '572532935490': 'banh-banh-quy',
  '930612217499': 'banh-banh-quy',
  '915139228653': 'banh-banh-quy',
  '813869734987': 'banh-banh-quy',
  '738561327210': 'banh-banh-quy',
  '701273665102': 'trai-cay-say',
};

export function categorizeStoreCatalog(catalog: CatalogPayload, categories: CategoryRow[]): CatalogPayload {
  const categoryById = new Map(categories.map((category) => [category.category_id, category]));
  return {
    ...catalog,
    categories,
    products: catalog.products.map((product) => {
      const category = categoryById.get(selectedCategories[product.product_id] ?? product.category_id);
      return { ...product, category, category_id: category?.category_id ?? '' };
    }),
  };
}
