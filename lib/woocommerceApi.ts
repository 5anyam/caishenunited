// Browser-safe catalog helpers and shared types.
// No WooCommerce keys here: these call this site's own /api routes, which talk to
// WooCommerce on the server (see lib/server/woocommerce.ts).

export interface WCImage {
  id?: number;
  src: string;
  alt?: string;
  srcset?: string;
}

export interface WCCategoryRef {
  id: number;
  name: string;
  slug?: string;
}

export interface VariationAttribute {
  id: number;
  name: string;
  option: string;
}

export interface ProductVariation {
  id: number;
  date_created: string;
  date_modified: string;
  description: string;
  permalink: string;
  sku: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  purchasable: boolean;
  stock_status: 'instock' | 'outofstock' | 'onbackorder';
  stock_quantity: number | null;
  manage_stock: boolean;
  image?: WCImage;
  attributes: VariationAttribute[];
  weight: string;
  dimensions: {
    length: string;
    width: string;
    height: string;
  };
}

export interface ProductAttribute {
  id: number;
  name: string;
  position: number;
  visible: boolean;
  variation: boolean;
  options: string[];
}

// ⭐ FIXED: Updated Product interface
export interface Product {
  id: number;
  name: string;
  slug: string;
  price: string;
  regular_price: string;
  description?: string;
  short_description?: string;
  images?: WCImage[];
  attributes?: ProductAttribute[];  // ⭐ FIXED: Changed from { option: string }[]
  type?: 'simple' | 'variable' | 'grouped' | 'external';  // ⭐ ADDED
  variations?: number[];  // ⭐ ADDED
  categories?: WCCategoryRef[];
  average_rating?: string;
  rating_count?: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  parent: number;
  description: string;
  display: string;
  image: WCImage | null;
  menu_order: number;
  count: number;
  _links: {
    self: Array<{ href: string }>;
    collection: Array<{ href: string }>;
  };
}

export interface Review {
  id: number;
  date_created: string;
  date_created_gmt: string;
  product_id: number;
  status: string;
  reviewer: string;
  reviewer_email: string;
  review: string;
  rating: number;
  verified: boolean;
  reviewer_avatar_urls: Record<string, string>;
  _links: {
    self: Array<{ href: string }>;
    collection: Array<{ href: string }>;
    up: Array<{ href: string }>;
  };
}

export type ReviewStatus = 'approved' | 'hold' | 'all' | 'spam' | 'unspam' | 'trash' | 'untrash';

export interface ReviewPayload {
  product_id: number;
  review: string;
  reviewer: string;
  reviewer_email?: string;
  rating: number;
  status?: Exclude<ReviewStatus, 'all'>;
}

/* Products */

// Every published product.
export async function fetchProducts(): Promise<Product[]> {
  const res = await fetch('/api/products');
  if (!res.ok) throw new Error(`Failed to fetch products: ${res.status}`);
  const data: unknown = await res.json();
  return Array.isArray(data) ? (data as Product[]) : [];
}

export async function fetchProductVariations(productId: number): Promise<ProductVariation[]> {
  try {
    const res = await fetch(`/api/products/${productId}/variations`);
    if (!res.ok) return [];
    const data: unknown = await res.json();
    return Array.isArray(data) ? (data as ProductVariation[]) : [];
  } catch {
    return [];
  }
}
