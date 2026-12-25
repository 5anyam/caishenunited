// app/api/reviews/route.ts
// Reads and creates product reviews on the Caishen WooCommerce store, server-side,
// so the browser never talks to WooCommerce with API keys directly.
import { NextRequest, NextResponse } from 'next/server';
import { createProductReview, getProductReviews, getRecentReviews } from '../../../../lib/server/woocommerce';

const stripHtml = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get('recent') === '1') {
    const recent = await getRecentReviews().catch(() => []);
    return NextResponse.json(
      recent
        .filter((r) => r.rating >= 1)
        .map((r) => ({
          id: r.id,
          reviewer: r.reviewer,
          review: stripHtml(r.review).slice(0, 300),
          rating: r.rating,
          product_name: r.product_name,
          product_id: r.product_id,
        })),
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    );
  }
  const productId = Number(request.nextUrl.searchParams.get('product'));
  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: 'Invalid product id' }, { status: 400 });
  }
  const reviews = await getProductReviews(productId).catch(() => []);
  return NextResponse.json(
    reviews.map((r) => ({
      id: r.id,
      reviewer: r.reviewer,
      review: r.review,
      rating: r.rating,
      date_created: r.date_created,
      verified: r.verified,
    }))
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  // Honeypot: real users never fill this hidden field
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ ok: true });
  }

  const productId = Number(body.product_id);
  const reviewer = String(body.reviewer ?? '').trim().slice(0, 80);
  const email = String(body.reviewer_email ?? '').trim().slice(0, 120);
  const review = String(body.review ?? '').trim().slice(0, 2000);
  const rating = Number(body.rating);

  if (!Number.isInteger(productId) || productId <= 0) {
    return NextResponse.json({ error: 'Invalid product' }, { status: 400 });
  }
  if (!reviewer || !review || review.length < 5) {
    return NextResponse.json({ error: 'Please enter your name and a review' }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email' }, { status: 400 });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'Please select a rating' }, { status: 400 });
  }

  try {
    const created = await createProductReview({
      product_id: productId,
      reviewer,
      reviewer_email: email,
      review,
      rating,
      status: 'approved',
    });
    return NextResponse.json({ ok: true, id: created.id });
  } catch (err) {
    console.error('[reviews] create failed', err);
    return NextResponse.json({ error: 'Could not submit review, please try again' }, { status: 502 });
  }
}
