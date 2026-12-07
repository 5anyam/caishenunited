// Public product catalog (published products only), served from the server so
// the WooCommerce keys stay private.
import { NextResponse } from 'next/server';
import { getAllProducts } from '../../../../lib/server/woocommerce';

// Data is cached for 60s by the WooCommerce fetch and the CDN headers below.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const products = await getAllProducts();
    return NextResponse.json(products, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (err) {
    console.error('[api/products] failed', err);
    return NextResponse.json({ error: 'Could not load products' }, { status: 502 });
  }
}
