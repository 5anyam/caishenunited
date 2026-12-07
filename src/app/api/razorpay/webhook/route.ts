// Razorpay webhook (event: order.paid). Backup for when the customer pays but
// closes the browser before /api/checkout/verify runs.
// Set up in Razorpay Dashboard > Webhooks with URL /api/razorpay/webhook and
// the same secret as RAZORPAY_WEBHOOK_SECRET.
import { NextRequest, NextResponse } from 'next/server';
import { isValidWebhookSignature } from '../../../../../lib/server/razorpay';
import { getOrder, metaValue, updateOrder } from '../../../../../lib/server/woocommerce';

export const dynamic = 'force-dynamic';

interface OrderPaidEvent {
  event?: string;
  payload?: {
    order?: { entity?: { id?: string; notes?: { wc_order_id?: string } } };
    payment?: { entity?: { id?: string } };
  };
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!isValidWebhookSignature(raw, request.headers.get('x-razorpay-signature') ?? '')) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: OrderPaidEvent;
  try {
    event = JSON.parse(raw) as OrderPaidEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }
  if (event.event !== 'order.paid') return NextResponse.json({ ok: true, ignored: true });

  const rzpOrderId = event.payload?.order?.entity?.id;
  const wcOrderId = Number(event.payload?.order?.entity?.notes?.wc_order_id);
  const paymentId = event.payload?.payment?.entity?.id;
  if (!rzpOrderId || !Number.isInteger(wcOrderId) || !paymentId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const order = await getOrder(wcOrderId);
    if (metaValue(order, '_razorpay_order_id') !== rzpOrderId) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    if (['pending', 'failed', 'cancelled'].includes(order.status)) {
      await updateOrder(wcOrderId, {
        set_paid: true,
        status: 'processing',
        transaction_id: paymentId,
        meta_data: [{ key: '_razorpay_payment_id', value: paymentId }],
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[razorpay/webhook] failed', err);
    // Non-2xx makes Razorpay retry later.
    return NextResponse.json({ error: 'Could not update order' }, { status: 502 });
  }
}
