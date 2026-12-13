import { NextRequest, NextResponse } from 'next/server';
import { addressEditState, findOrderForCustomer } from '../../../../../lib/server/orderAccess';

export const dynamic = 'force-dynamic';

// Same message whether the order doesn't exist or the details don't match.
const NOT_FOUND = 'No order found with these details. Please check the order number, email and phone.';

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const orderId = Number(String(b.orderId ?? '').replace(/^#/, ''));
  const email = String(b.email ?? '').slice(0, 120);
  const phone = String(b.phone ?? '').slice(0, 20);
  if (!orderId || !email || !phone) {
    return NextResponse.json({ error: 'Please enter order number, email and phone' }, { status: 400 });
  }
  try {
    const order = await findOrderForCustomer(orderId, email, phone);
    if (!order) return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    const state = await addressEditState(order);
    const s = (order as unknown as { shipping: Record<string, string> }).shipping ?? {};
    return NextResponse.json({
      id: order.id,
      status: order.status,
      date_created: order.date_created,
      total: order.total,
      payment_method_title: order.payment_method_title,
      items: order.line_items.map((l) => ({ name: l.name, quantity: l.quantity })),
      shipping: {
        name: [s.first_name, s.last_name].filter(Boolean).join(' '),
        address: [s.address_1, s.address_2].filter(Boolean).join(', '),
        city: s.city ?? '',
        state: s.state ?? '',
        pincode: s.postcode ?? '',
      },
      ...state,
    });
  } catch (err) {
    console.error('[orders/lookup] failed', err);
    return NextResponse.json({ error: 'Could not load the order, please try again' }, { status: 502 });
  }
}
