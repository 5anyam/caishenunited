// Marks an unpaid online order failed/cancelled when the customer closes or fails
// the payment. Needs the order key, and only touches orders still pending.
import { NextRequest, NextResponse } from 'next/server';
import { getOrder, updateOrder } from '../../../../../lib/server/woocommerce';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const orderId = Number(b.orderId);
  const orderKey = String(b.orderKey ?? '');
  const status = b.reason === 'failed' ? 'failed' : 'cancelled';
  if (!Number.isInteger(orderId) || !orderKey) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  try {
    const order = await getOrder(orderId);
    if (order.order_key !== orderKey) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }
    if (order.status === 'pending' && order.payment_method === 'razorpay') {
      await updateOrder(orderId, { status });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not update order' }, { status: 502 });
  }
}
