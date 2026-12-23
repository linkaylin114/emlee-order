/**
 * Emlee Order — Google Sheets Compatible Data Schema
 * Matches the 6 planned spreadsheet tabs:
 * PRODUCTS, VARIANTS, IMAGES, CATEGORIES, COLLECTIONS, SETTINGS
 * Spreadsheet ID: 1q2gWoyGQiAtSlpmAFRw3V_g82SvUtjnSJYQpPAZVWgc
 */

export interface ProductRow {
  product_id: string;
  slug: string;
  name: string;
  brand: string;
  category_id: string;
  category_ids?: string[];
  collection_ids: string[]; // Comma-separated in Sheets, parsed to array
  short_description: string;
  description: string;
  origin: string;
  shelf_life: string;
  storage_note: string;
  badge_text?: string;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

export interface VariantRow {
  variant_id: string;
  product_id: string;
  variant_name: string;
  flavor?: string;
  weight_or_pack?: string;
  price_vnd: number;
  compare_at_price_vnd?: number;
  sku: string;
  image_id?: string;
  in_stock: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface ImageRow {
  image_id: string;
  product_id: string;
  url: string;
  drive_file_id?: string;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
}

export interface CategoryRow {
  category_id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
}

export interface CollectionRow {
  collection_id: string;
  slug: string;
  name: string;
  season_label: string;
  banner_title: string;
  banner_subtitle: string;
  sort_order: number;
  is_active: boolean;
}

export interface SettingRow {
  key: string;
  value: string;
  group: 'hero' | 'brand' | 'contact' | 'policy' | 'order_guide';
  description?: string;
}

export interface RawSheetTables {
  PRODUCTS: ProductRow[];
  VARIANTS: VariantRow[];
  IMAGES: ImageRow[];
  CATEGORIES: CategoryRow[];
  COLLECTIONS: CollectionRow[];
  SETTINGS: SettingRow[];
}

export interface CatalogProduct extends ProductRow {
  category?: CategoryRow;
  collections: CollectionRow[];
  variants: VariantRow[];
  images: ImageRow[];
  minPriceVnd: number;
  maxPriceVnd: number;
  defaultVariant: VariantRow;
  hasStock: boolean;
}

export interface SiteSettings {
  brand_name: string;
  brand_tagline: string;
  campaign_kicker: string;
  hero_title: string;
  hero_subtitle: string;
  hero_cta_label: string;
  hero_image_url: string;
  order_batch_note: string;
  contact_facebook: string;
  contact_facebook_url: string;
  contact_group: string;
  contact_group_url: string;
  contact_zalo: string;
  contact_phone: string;
  contact_hours?: string;
  contact_instagram?: string;
  contact_instagram_url?: string;
  shipping_policy?: string;
  storage_policy?: string;
  order_guide_step_1: string;
  order_guide_step_2: string;
  order_guide_step_3: string;
  order_guide_step_4: string;
}

export interface CatalogMeta {
  source: 'demo' | 'google_sheets' | 'manual';
  isDemoData: boolean;
  spreadsheetId: string;
  demoNotice: string;
  updatedAt: string;
}

export interface CatalogPayload {
  picksOrder?: string[];
  meta: CatalogMeta;
  settings: SiteSettings;
  categories: CategoryRow[];
  collections: CollectionRow[];
  products: CatalogProduct[];
}

export interface CartItem {
  productId: string;
  variantId: string;
  productName: string;
  brand: string;
  variantName: string;
  priceVnd: number;
  imageUrl: string;
  quantity: number;
}

export type SortOption = 'default' | 'price_asc' | 'price_desc' | 'newest';

export interface ManualProductUpdate {
  category_id?: string;
  category_ids?: string[];
  name?: string;
  brand?: string;
  short_description?: string;
  description?: string;
  origin?: string;
  stock?: Record<string, boolean>;
  hidden?: boolean;
  badge_text?: string;
  shelf_life?: string;
  storage_note?: string;
  sort_order?: number;
  is_featured?: boolean;
  collection_ids?: string[];
  variants?: VariantRow[];
  images?: ImageRow[];
  prices?: Record<string, number>;
}

export interface EditableCatalogProduct {
  product: CatalogProduct;
  update: ManualProductUpdate;
  manual?: boolean;
}

export interface ProductEditorImage {
  image_id: string;
  url: string;
  data?: string;
}

export type CartPriceUpdate = Pick<CartItem, "productId" | "variantId" | "priceVnd">;
