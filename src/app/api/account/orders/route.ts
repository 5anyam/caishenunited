// The logged-in customer's own orders. Identity comes from the signed session
// cookie, never from the browser.
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '../../../../../lib/server/session';
import { wcGet, type WCOrder } from '../../../../../lib/server/woocommerce';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = getSession(request);
  if (!session) return NextResponse.json({ error: 'Please log in again' }, { status: 401 });
  try {
    // Orders placed while logged in, plus older guest orders placed with the
    // same email (WooCommerce links these the same way on registration).
    const email = (session.email || '').toLowerCase();
    const [own, guest] = await Promise.all([
      wcGet<WCOrder[]>('/orders', { customer: session.id, per_page: 50, order: 'desc', orderby: 'date' }),
      email
        ? wcGet<WCOrder[]>('/orders', { search: email, customer: 0, per_page: 50, order: 'desc', orderby: 'date' }).catch(
            () => [] as WCOrder[]
          )
        : Promise.resolve([] as WCOrder[]),
    ]);
    const seen = new Set(own.map((o) => o.id));
    const orders = [
      ...own,
      ...guest.filter((o) => !seen.has(o.id) && (o.billing?.email || '').toLowerCase() === email),
    ].sort((x, y) => (x.date_created < y.date_created ? 1 : -1));
    return NextResponse.json(
      orders.map((o) => ({
        id: o.id,
        status: o.status,
        total: o.total,
        date_created: o.date_created,
        payment_method_title: o.payment_method_title,
        billing: o.billing,
        line_items: o.line_items.map((l) => ({ id: l.id, name: l.name, quantity: l.quantity, total: l.total })),
      })),
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[account/orders] failed', err);
    return NextResponse.json({ error: 'Could not load orders' }, { status: 502 });
  }
}
