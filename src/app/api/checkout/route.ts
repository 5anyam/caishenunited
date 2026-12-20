// Creates the WooCommerce order on the server. Prices, coupon, COD fee and free
// gifts are all computed here from WooCommerce data; the browser only sends
// product ids, quantities, address and choices.
import { NextRequest, NextResponse } from 'next/server';
import {
  addOrderNote,
  createOrder,
  getProductsByIds,
  getVariation,
  updateOrder,
} from '../../../../lib/server/woocommerce';
import { createRazorpayOrder, razorpayKeyId } from '../../../../lib/server/razorpay';
import { getSession } from '../../../../lib/server/session';
import {
  COD_FEE,
  GST_RATE,
  isChargerProtectorProduct,
  lineTotal,
  packSaving,
  validateCoupon,
  type PaymentMethod,
} from '../../../../lib/pricing';
import { getFreeGiftStatus, isMobileCoverProduct } from '../../../../lib/freeGifts';

export const dynamic = 'force-dynamic';

const MAX_LINES = 30;
const MAX_QTY = 20;

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

interface CheckoutBody {
  items?: Array<{ product_id?: unknown; variation_id?: unknown; quantity?: unknown }>;
  customer?: Record<string, unknown>;
  coupon?: unknown;
  payment_method?: unknown;
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const session = getSession(request);
  if (!session) {
    return NextResponse.json(
      { error: 'Please log in to place your order', code: 'LOGIN_REQUIRED' },
      { status: 401 }
    );
  }

  let body: CheckoutBody;
  try {
    body = (await request.json()) as CheckoutBody;
  } catch {
    return bad('Invalid request');
  }

  /* ---- Customer details ---- */
  const c = body.customer ?? {};
  const customer = {
    name: str(c.name, 100),
    email: str(c.email, 120),
    phone: str(c.phone, 10),
    whatsapp: str(c.whatsapp, 10),
    address: str(c.address, 300),
    pincode: str(c.pincode, 6),
    city: str(c.city, 80),
    state: str(c.state, 80),
    notes: str(c.notes, 500),
  };
  if (!customer.name || !customer.address || !customer.city || !customer.state) {
    return bad('Please fill in your name and full address');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) return bad('Please enter a valid email');
  if (!/^[0-9]{10}$/.test(customer.phone) || !/^[0-9]{10}$/.test(customer.whatsapp)) {
    return bad('Please enter valid 10-digit phone numbers');
  }
  if (!/^[0-9]{6}$/.test(customer.pincode)) return bad('Please enter a valid 6-digit pincode');

  const paymentMethod: PaymentMethod = body.payment_method === 'cod' ? 'cod' : 'online';

  /* ---- Cart lines ---- */
  const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_LINES + 1) : [];
  if (rawItems.length === 0) return bad('Your cart is empty');
  if (rawItems.length > MAX_LINES) return bad('Too many items in cart');
  const lines = rawItems.map((i) => ({
    productId: Number(i.product_id),
    variationId: i.variation_id == null ? undefined : Number(i.variation_id),
    quantity: Number(i.quantity),
  }));
  if (
    lines.some(
      (l) =>
        !Number.isInteger(l.productId) ||
        l.productId <= 0 ||
        !Number.isInteger(l.quantity) ||
        l.quantity < 1 ||
        l.quantity > MAX_QTY ||
        (l.variationId !== undefined && (!Number.isInteger(l.variationId) || l.variationId <= 0))
    )
  ) {
    return bad('Invalid cart item');
  }

  /* ---- Real prices from WooCommerce ---- */
  let priced: Array<{
    productId: number;
    variationId?: number;
    quantity: number;
    name: string;
    unitPrice: number;
    isMobileCover: boolean;
    isChargerProtector: boolean;
  }>;
  try {
    const products = await getProductsByIds(Array.from(new Set(lines.map((l) => l.productId))));
    const byId = new Map(products.map((p) => [p.id, p]));
    priced = await Promise.all(
      lines.map(async (l) => {
        const p = byId.get(l.productId) as
          | (typeof products)[number] & { purchasable?: boolean; stock_status?: string }
          | undefined;
        if (!p || p.purchasable === false) throw new Error(`A product in your cart is no longer available`);
        let price = p.price;
        let stock = p.stock_status;
        if (p.type === 'variable') {
          if (!l.variationId) throw new Error(`Please choose an option for ${p.name}`);
          const v = await getVariation(p.id, l.variationId);
          if (!v.purchasable) throw new Error(`${p.name} option is no longer available`);
          price = v.price;
          stock = v.stock_status;
        }
        if (stock === 'outofstock') throw new Error(`${p.name} is out of stock`);
        const unitPrice = parseFloat(price);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new Error(`${p.name} has no price`);
        return {
          productId: p.id,
          variationId: p.type === 'variable' ? l.variationId : undefined,
          quantity: l.quantity,
          name: p.name,
          unitPrice,
          isMobileCover: isMobileCoverProduct(p.categories),
          isChargerProtector: isChargerProtectorProduct(p.categories),
        };
      })
    );
  } catch (err) {
    return bad(err instanceof Error ? err.message : 'Could not check your cart', 409);
  }

  /* ---- Totals ---- */
  const charge = (l: (typeof priced)[number]) => lineTotal({ ...l, price: l.unitPrice });
  const subtotal = priced.reduce((s, l) => s + charge(l), 0);
  const packDiscount = priced.reduce((s, l) => s + packSaving({ ...l, price: l.unitPrice }), 0);
  let couponCode = '';
  let discount = 0;
  if (typeof body.coupon === 'string' && body.coupon.trim()) {
    const v = validateCoupon(body.coupon, subtotal);
    if (!v.valid) return bad(v.message);
    couponCode = v.code;
    discount = v.discount;
  }
  const codFee = paymentMethod === 'cod' ? COD_FEE : 0;
  const total = Math.round((subtotal - discount + codFee) * 100) / 100;
  const freeGift = getFreeGiftStatus(
    priced.map((l) => ({ price: String(l.unitPrice), quantity: l.quantity, isMobileCover: l.isMobileCover }))
  );

  /* ---- WooCommerce order ---- */
  const fullAddress = `${customer.address}, ${customer.city}, ${customer.state} - ${customer.pincode}`;
  const address = {
    first_name: customer.name,
    last_name: '',
    address_1: customer.address,
    address_2: '',
    city: customer.city,
    state: customer.state,
    postcode: customer.pincode,
    country: 'IN',
  };

  let order;
  try {
    order = await createOrder({
      payment_method: paymentMethod === 'cod' ? 'cod' : 'razorpay',
      payment_method_title:
        paymentMethod === 'cod' ? 'Cash on Delivery' : 'Razorpay (Credit Card/Debit Card/NetBanking/UPI)',
      status: paymentMethod === 'cod' ? 'processing' : 'pending',
      set_paid: false,
      customer_id: session.id,
      // Account email, so the order always shows on the customer's dashboard.
      billing: { ...address, email: session.email || customer.email, phone: customer.phone },
      shipping: address,
      // Pack offer and coupon are spread over the items (ex-GST). A negative fee line would make
      // WooCommerce take GST off the discount as well.
      line_items: priced.map((l) => {
        const net = (l.unitPrice * l.quantity) / (1 + GST_RATE);
        const payable = charge(l) / (1 + GST_RATE);
        return {
          product_id: l.productId,
          ...(l.variationId ? { variation_id: l.variationId } : {}),
          quantity: l.quantity,
          ...(discount > 0 || packDiscount > 0
            ? { subtotal: net.toFixed(4), total: (payable * (1 - discount / subtotal)).toFixed(4) }
            : {}),
        };
      }),
      fee_lines: codFee ? [{ name: 'COD Charges', total: codFee.toString(), tax_status: 'none' }] : [],
      customer_note:
        (customer.notes ? `${customer.notes}\n\n` : '') +
        `WhatsApp: ${customer.whatsapp}\nFull Address: ${fullAddress}` +
        (packDiscount ? `\n2 Pack Offer: ₹${packDiscount} discount` : '') +
        (couponCode ? `\nCoupon Applied: ${couponCode} (₹${discount} discount)` : '') +
        (freeGift.eligible ? `\nFree Gifts: Premium Sticky Pad + Cable Protector` : ''),
      meta_data: [
        { key: 'whatsapp_number', value: customer.whatsapp },
        { key: 'free_gifts', value: freeGift.eligible ? 'yes' : 'no' },
        { key: 'full_address', value: fullAddress },
        { key: 'original_subtotal', value: subtotal.toString() },
        { key: 'delivery_charges', value: '0' },
        { key: 'final_total', value: total.toString() },
        { key: 'user_type', value: 'registered' },
        { key: 'payment_mode', value: paymentMethod },
        ...(packDiscount ? [{ key: 'pack_discount', value: packDiscount.toString() }] : []),
        ...(couponCode
          ? [
              { key: 'coupon_code', value: couponCode },
              { key: 'coupon_discount', value: discount.toString() },
            ]
          : []),
      ],
    });
  } catch (err) {
    console.error('[checkout] create order failed', err);
    return bad('Could not place your order, please try again', 502);
  }

  if (Math.abs(parseFloat(order.total) - total) > 1) {
    await addOrderNote(
      order.id,
      `Website total ₹${total.toFixed(2)} differs from WooCommerce total ₹${order.total}. Check tax settings.`
    );
  }

  const result = {
    orderId: order.id,
    orderKey: order.order_key,
    total,
    subtotal,
    discount,
    codFee,
    paymentMethod,
  };

  if (paymentMethod === 'cod') return NextResponse.json(result);

  /* ---- Razorpay order for online payment ---- */
  try {
    const rzp = await createRazorpayOrder({
      amountPaise: Math.round(total * 100),
      receipt: `wc_${order.id}`,
      notes: { wc_order_id: String(order.id) },
    });
    await updateOrder(order.id, { meta_data: [{ key: '_razorpay_order_id', value: rzp.id }] });
    return NextResponse.json({
      ...result,
      razorpay: { keyId: razorpayKeyId(), orderId: rzp.id, amount: rzp.amount, currency: rzp.currency },
    });
  } catch (err) {
    console.error('[checkout] razorpay order failed', err);
    await updateOrder(order.id, { status: 'cancelled' }).catch(() => undefined);
    return bad('Online payment is unavailable right now, please try again or choose Cash on Delivery', 502);
  }
}
