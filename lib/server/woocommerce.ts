// Server-only WooCommerce client. The consumer key/secret come from env vars
// and never reach the browser; browser code goes through /api/* routes instead.
import 'server-only';
import type { Product, ProductVariation, Review } from '../woocommerceApi';

const WC_BASE = 'https://cms.caishenunited.com/wp-json/wc/v3';

function authHeader(): string {
  const key = process.env.WC_CONSUMER_KEY || process.env.CONSUMER_KEY;
  const secret = process.env.WC_CONSUMER_SECRET || process.env.CONSUMER_SECRET;
  if (!key || !secret) {
    throw new Error('WooCommerce credentials are not configured (WC_CONSUMER_KEY / WC_CONSUMER_SECRET)');
  }
  return `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;
}

type Query = Record<string, string | number | boolean | undefined>;

function toQuery(params?: Query): string {
  if (!params) return '';
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `?${qs}` : '';
}

export class WooError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function wcRequest<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  opts: { query?: Query; body?: unknown; revalidate?: number } = {}
): Promise<{ data: T; headers: Headers }> {
  const res = await fetch(`${WC_BASE}${path}${toQuery(opts.query)}`, {
    method,
    headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    ...(method === 'GET' && opts.revalidate !== undefined
      ? { next: { revalidate: opts.revalidate } }
      : { cache: 'no-store' as const }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new WooError(res.status, err?.message || `WooCommerce ${method} ${path} failed: ${res.status}`);
  }
  return { data: (await res.json()) as T, headers: res.headers };
}

export const wcGet = <T>(path: string, query?: Query, revalidate?: number) =>
  wcRequest<T>('GET', path, { query, revalidate }).then((r) => r.data);
export const wcPost = <T>(path: string, body: unknown) =>
  wcRequest<T>('POST', path, { body }).then((r) => r.data);
export const wcPut = <T>(path: string, body: unknown) =>
  wcRequest<T>('PUT', path, { body }).then((r) => r.data);

/* ---------------- Catalog (public data only) ---------------- */

// All published products, across every page (WooCommerce caps a page at 100).
export async function getAllProducts(): Promise<Product[]> {
  const page = (n: number) =>
    wcRequest<Product[]>('GET', '/products', {
      query: { status: 'publish', per_page: 100, page: n },
      revalidate: 60,
    });
  const first = await page(1);
  const totalPages = Number(first.headers.get('x-wp-totalpages')) || 1;
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, totalPages - 1) }, (_, i) => page(i + 2))
  );
  const all = [first, ...rest].flatMap((r) => (Array.isArray(r.data) ? r.data : []));
  return Array.from(new Map(all.map((p) => [p.id, p])).values());
}

// One product by slug (or numeric id), ~15 KB instead of the whole catalog.
export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const bySlug = await wcGet<Product[]>('/products', { slug, status: 'publish' }, 60);
  if (bySlug[0]) return bySlug[0];
  if (/^[0-9]+$/.test(slug)) {
    return wcGet<Product>(`/products/${slug}`, undefined, 60)
      .then((p) => ((p as Product & { status?: string }).status === 'publish' ? p : undefined))
      .catch(() => undefined);
  }
  return undefined;
}

const stripHtml = (html?: string) =>
  (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Just what listing pages and product cards use. The full WooCommerce product is
// ~12 KB (descriptions, 6 images each with every size); this is well under 1 KB.
export function toListing(p: Product): Product {
  const x = p as Product & {
    sale_price?: string;
    on_sale?: boolean;
    stock_status?: string;
    images?: Array<{ src: string; alt?: string; srcset?: string }>;
  };
  return {
    id: x.id,
    name: x.name,
    slug: x.slug,
    price: x.price,
    regular_price: x.regular_price,
    sale_price: x.sale_price,
    on_sale: x.on_sale,
    type: x.type,
    stock_status: x.stock_status,
    average_rating: x.average_rating,
    rating_count: x.rating_count,
    categories: (x.categories ?? []).map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    images: (x.images ?? []).slice(0, 1).map((i) => ({ src: i.src, alt: i.alt, srcset: i.srcset })),
    short_description: stripHtml(x.short_description).slice(0, 200),
  } as Product;
}

export async function getCatalog(): Promise<Product[]> {
  return (await getAllProducts()).map(toListing);
}

export async function getProductsByIds(ids: number[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  return wcGet<Product[]>('/products', {
    include: ids.join(','),
    per_page: 100,
    status: 'publish',
  });
}

export function getVariations(productId: number): Promise<ProductVariation[]> {
  return wcGet<ProductVariation[]>(`/products/${productId}/variations`, { per_page: 100 }, 60);
}

export function getVariation(productId: number, variationId: number): Promise<ProductVariation> {
  return wcGet<ProductVariation>(`/products/${productId}/variations/${variationId}`);
}

/* ---------------- Reviews ---------------- */

export function getProductReviews(productId: number): Promise<Review[]> {
  return wcGet<Review[]>('/products/reviews', {
    product: productId,
    per_page: 100,
    status: 'approved',
  });
}

// Latest approved reviews across all products (for the homepage).
export function getRecentReviews(): Promise<(Review & { product_name: string })[]> {
  return wcGet('/products/reviews', { per_page: 12, status: 'approved', orderby: 'date', order: 'desc' }, 300);
}

export function createProductReview(body: {
  product_id: number;
  review: string;
  reviewer: string;
  reviewer_email: string;
  rating: number;
  status: 'approved' | 'hold';
}): Promise<Review> {
  return wcPost<Review>('/products/reviews', body);
}

/* ---------------- Orders ---------------- */

export interface WCMeta {
  key: string;
  value: unknown;
}

export interface WCOrder {
  id: number;
  order_key: string;
  status: string;
  total: string;
  currency: string;
  customer_id: number;
  payment_method: string;
  payment_method_title: string;
  date_created: string;
  billing: Record<string, string>;
  line_items: Array<{ id: number; name: string; quantity: number; total: string; product_id: number }>;
  meta_data: WCMeta[];
}

export const getOrder = (id: number) => wcGet<WCOrder>(`/orders/${id}`);
export const createOrder = (body: unknown) => wcPost<WCOrder>('/orders', body);
export const updateOrder = (id: number, body: unknown) => wcPut<WCOrder>(`/orders/${id}`, body);
export const addOrderNote = (id: number, note: string) =>
  wcPost(`/orders/${id}/notes`, { note, customer_note: false }).catch(() => undefined);

export const metaValue = (order: WCOrder, key: string): unknown =>
  order.meta_data?.find((m) => m.key === key)?.value;
