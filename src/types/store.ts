export type SectionKey = 'mugs' | 'poster' | 'puzzle';
export type ProductSection = SectionKey;
export type DeliveryType = 'home' | 'desk';
export type WilayaDeliveryMode = 'both' | 'home_only' | 'desk_only';
export type OrderStatus =
  | 'new'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'returned'
  | 'cancelled';

export const ORDER_STATUS_AR: Record<OrderStatus, string> = {
  new: 'جديد',
  confirmed: 'مؤكد',
  shipped: 'تم الشحن',
  delivered: 'تم التسليم',
  returned: 'مرتجع',
  cancelled: 'ملغى',
};

export interface Category {
  id: string;
  slug: string;
  name: string;
  name_ar: string;
  image_url: string;
  section?: SectionKey;
  sort_order: number;
  active: boolean;
}

export interface TrendingConfig {
  mode: 'auto' | 'manual' | 'mixed';
  days: 7 | 30 | 90 | 3650;
  limit: number;
}

export interface SubFilter {
  id: string;
  category_id: string;
  name: string;
  sort_order: number;
}

export interface ProductType {
  id: string;
  name: string;
  name_ar: string;
  image_url: string;
  section: ProductSection;
  sort_order: number;
  active: boolean;
}

export interface SectionItem {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string;
  image_url: string;
  link: string;
  sort_order: number;
  active: boolean;
}

export interface HeroSlide {
  id: string;
  image_url: string;
  link: string;
  section?: SectionKey;
  sort_order: number;
  active: boolean;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface SectionHeroConfig {
  interval: number;
  button_text: string;
  button_link: string;
}

export interface ProductColor {
  name: string;
  name_ar: string;
  hex: string;
  image?: string;
  in_stock: boolean;
}

export interface ColorPaletteItem {
  name: string;
  name_ar: string;
  hex: string;
}

export interface ProductVariant {
  type_id: string;
  extra: number;
  in_stock: boolean;
  image?: string | null;
  images?: string[];
}

export interface ProductSizeOption {
  name: string;
  extra: number;
  in_stock: boolean;
  image?: string | null;
  images?: string[];
}

export interface Product {
  id: string;
  name: string;
  price: number;
  old_price: number | null;
  images: string[];
  colors?: ProductColor[];
  variants?: ProductVariant[];
  sizes?: ProductSizeOption[];
  category_id: string;
  sub_filter_id: string | null;
  product_type_id: string | null;
  section: ProductSection;
  description: string;
  in_stock: boolean;
  is_trending: boolean;
  is_featured: boolean;
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface DeliveryRate {
  wilaya_code: number;
  wilaya_name: string;
  home_price: number;
  desk_price: number;
  return_price: number;
  enabled: boolean;
}

export interface ZrOffice {
  id: string;
  wilaya_code: number;
  name: string;
  name_ar?: string | null;
  office_type?: string | null;
  pickup: boolean;
  commune: string;
  address?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  hours?: string | null;
  active: boolean;
  sort_order?: number | null;
  created_at?: string | null;
}

export type CouponType = 'percent' | 'fixed' | 'free_shipping';

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  min_order: number;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  created_at?: string;
}

export interface PuzzleTier {
  min: number;
  percent: number;
}

export interface PuzzleConfig {
  slots: number;
  rows: number[];
  price: number;
  tiers: PuzzleTier[];
  custom_extra: number;
}

export type PuzzleCell =
  | { slot: number; product_id: string }
  | { slot: number; custom_path: string };

export interface PuzzleSummary {
  cellCount: number;
  customCount: number;
  baseTotal: number;
  discountPercent: number;
  finalTotal: number;
}

export interface OrderItemPayload {
  kind?: 'product' | 'puzzle';
  product_id?: string;
  qty: number;
  color?: string;
  color_ar?: string;
  color_hex?: string;
  type_id?: string;
  type_name?: string;
  extra?: number;
  name?: string;
  price?: number;
  image?: string;
  size?: string;
  cells?: PuzzleCell[];
  puzzle_summary?: PuzzleSummary;
  discount_percent?: number;
  custom_count?: number;
}

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  wilaya_code: number;
  wilaya_name: string;
  commune: string;
  address: string;
  delivery_type: DeliveryType;
  desk_office_id?: string | null;
  desk_name: string | null;
  notes: string | null;
  items: OrderItemPayload[];
  subtotal: number;
  discount?: number;
  coupon_code?: string | null;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  tracking_number: string | null;
  is_custom: boolean;
  custom_design_urls: string[] | null;
  created_at: string;
}

export interface SingleFontConfig {
  family: string;
  weight: number;
  source: 'google' | 'file';
  url: string;
  scale?: number;
  letter_spacing?: number;
}

export interface StoreFontsConfig {
  latin: SingleFontConfig;
  arabic: SingleFontConfig;
  latin_name?: string;
  latin_url?: string;
  arabic_name?: string;
  arabic_url?: string;
}

export interface PromoMessage {
  id: string;
  text: string;
  text_en?: string;
  link: string;
  section?: SectionKey;
  starts_at?: string | null;
  ends_at?: string | null;
  active: boolean;
}

export interface StoreSettings {
  store_name: string;
  logo_url: string;
  favicon_url: string;
  bg1_url: string;
  bg2_url: string;
  colors: {
    blue_primary: string;
    bg_pale: string;
    red_accent: string;
    green_accent: string;
    gray_btn?: string;
    product_title: string;
    section_teal: string;
    header_pill_color?: string;
    header_pill_opacity?: number;
  };
  color_palette?: ColorPaletteItem[];
  fonts: StoreFontsConfig;
  phone: string;
  whatsapp: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  address: string;
  working_hours: string;
  about_title: string;
  about_title_ar: string;
  about_text: string;
  about_text_ar: string;
  about_image: string;
  footer_text: string;
  currency_label: string;
  maintenance_mode: boolean;
  maintenance_message?: string;
  hero_interval_seconds?: number;
  hero_config?: Partial<Record<SectionKey, Partial<SectionHeroConfig>>>;
  promo_strip: {
    text: string;
    link: string;
    enabled?: boolean;
    messages?: PromoMessage[];
  };
  green_button: {
    text: string;
    link: string;
  };
  free_delivery_threshold: {
    amount: number;
  };
  trending_config?: TrendingConfig;
  puzzle_config?: PuzzleConfig;
  frame_sizes?: string[];
  font_scale?: number;
  wilaya_delivery_modes?: Record<string, WilayaDeliveryMode>;
  zr_offices?: ZrOffice[];
  hide_products_without_image?: boolean;
  telegram_notifications_enabled?: boolean;
  interface_texts: {
    categories_title: string;
    products_title: string;
    trending_title: string;
    may_you_like_title: string;
    order_now_btn: string;
    add_to_cart_btn: string;
    load_more_btn: string;
    trending_mode: 'auto' | 'manual';
    may_you_like_mode: 'category' | 'manual';
  };
}

export interface CartItem {
  kind?: 'product' | 'puzzle';
  product: Product;
  qty: number;
  color?: string;
  color_ar?: string;
  color_hex?: string;
  type_id?: string;
  type_name?: string;
  type_extra?: number;
  type_image?: string;
  size?: string;
  size_extra?: number;
  size_image?: string;
  puzzle_id?: string;
  puzzle_cells?: PuzzleCell[];
  puzzle_price?: number;
  puzzle_summary?: PuzzleSummary;
}
