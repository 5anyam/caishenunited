// Customer changes the delivery address of their own, not-yet-shipped order.
import { NextRequest, NextResponse } from 'next/server';
import { addressEditState, findOrderForCustomer } from '../../../../../lib/server/orderAccess';
import { updateOrder, wcPost } from '../../../../../lib/server/woocommerce';
import { INDIAN_STATES } from '../../../../../lib/indianStates';

export const dynamic = 'force-dynamic';

const str = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const orderId = Number(String(b.orderId ?? '').replace(/^#/, ''));
  const email = String(b.email ?? '').slice(0, 120);
  const phone = String(b.phone ?? '').slice(0, 20);
  const a = (b.address ?? {}) as Record<string, unknown>;
  const next = {
    name: str(a.name, 100),
    address: str(a.address, 300),
    city: str(a.city, 80),
    state: str(a.state, 80),
    pincode: str(a.pincode, 6),
  };

  if (!next.name || next.address.length < 10 || !next.city) {
    return NextResponse.json({ error: 'Please enter your name and full address' }, { status: 400 });
  }
  if (!(INDIAN_STATES as readonly string[]).includes(next.state)) {
    return NextResponse.json({ error: 'Please select your state' }, { status: 400 });
  }
  if (!/^[1-9][0-9]{5}$/.test(next.pincode)) {
    return NextResponse.json({ error: 'Please enter a valid 6-digit pincode' }, { status: 400 });
  }

  try {
    const order = await findOrderForCustomer(orderId, email, phone);
    if (!order) {
      return NextResponse.json({ error: 'No order found with these details.' }, { status: 404 });
    }
    const state = await addressEditState(order);
    if (!state.editable) return NextResponse.json({ error: state.reason }, { status: 409 });

    const old = (order as unknown as { shipping: Record<string, string> }).shipping ?? {};
    const oldText = `${[old.first_name, old.last_name].filter(Boolean).join(' ')}, ${[old.address_1, old.address_2]
      .filter(Boolean)
      .join(', ')}, ${old.city}, ${old.state} - ${old.postcode}`;
    const fullAddress = `${next.address}, ${next.city}, ${next.state} - ${next.pincode}`;
    const fields = {
      first_name: next.name,
      last_name: '',
      address_1: next.address,
      address_2: '',
      city: next.city,
      state: next.state,
      postcode: next.pincode,
      country: 'IN',
    };

    // Billing keeps the customer's email/phone; only the address parts change.
    await updateOrder(order.id, {
      shipping: fields,
      billing: fields,
      meta_data: [{ key: 'full_address', value: fullAddress }],
    });

    // Private note for the team (old + new), customer note emails the customer.
    await wcPost(`/orders/${order.id}/notes`, {
      note: `Customer changed the delivery address on the website.\nOld: ${oldText}\nNew: ${next.name}, ${fullAddress}`,
      customer_note: false,
    }).catch(() => undefined);
    await wcPost(`/orders/${order.id}/notes`, {
      note: `Your delivery address was updated to: ${next.name}, ${fullAddress}. If you didn't make this change, please contact us on WhatsApp right away.`,
      customer_note: true,
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, shipping: next });
  } catch (err) {
    console.error('[orders/address] failed', err);
    return NextResponse.json({ error: 'Could not update the address, please try again' }, { status: 502 });
  }
}
