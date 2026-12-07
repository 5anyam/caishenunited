// Marks an order paid only after the Razorpay signature is verified with the
// key secret on the server.
import { NextRequest, NextResponse } from 'next/server';
import { getOrder, metaValue, updateOrder } from '../../../../../lib/server/woocommerce';
import { isValidPaymentSignature } from '../../../../../lib/server/razorpay';

export const dynamic = 'force-dynamic';

const PAYABLE = ['pending', 'failed', 'cancelled'];

export async function POST(request: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  const orderId = Number(b.orderId);
  const orderKey = String(b.orderKey ?? '');
  const rzpOrderId = String(b.razorpay_order_id ?? '');
  const paymentId = String(b.razorpay_payment_id ?? '');
  const signature = String(b.razorpay_signature ?? '');

  if (!Number.isInteger(orderId) || !orderKey || !rzpOrderId || !paymentId || !signature) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
  if (!isValidPaymentSignature(rzpOrderId, paymentId, signature)) {
    return NextResponse.json({ error: 'Payment could not be verified' }, { status: 400 });
  }

  try {
    const order = await getOrder(orderId);
    if (order.order_key !== orderKey || metaValue(order, '_razorpay_order_id') !== rzpOrderId) {
      return NextResponse.json({ error: 'Payment could not be verified' }, { status: 400 });
    }
    if (PAYABLE.includes(order.status)) {
      await updateOrder(orderId, {
        set_paid: true,
        status: 'processing',
        transaction_id: paymentId,
        meta_data: [
          { key: '_razorpay_payment_id', value: paymentId },
          { key: 'payment_captured_at', value: new Date().toISOString() },
        ],
      });
    }
    return NextResponse.json({ ok: true, orderId, total: order.total });
  } catch (err) {
    console.error('[checkout/verify] failed', err);
    return NextResponse.json({ error: 'Could not update order' }, { status: 502 });
  }
}
