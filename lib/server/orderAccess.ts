// Lets a customer (usually a guest) reach their own order by proving they know
// the order number, the email AND the phone number used on it.
import 'server-only';
import { getOrder, wcGet, type WCOrder } from './woocommerce';

export const EDITABLE_STATUSES = ['pending', 'processing', 'on-hold'];

// The shipping plugin adds a note like "SHIPPER : Delhivery | TRACKING : ..."
// once a shipment is booked; after that the address must be changed with the courier.
const SHIPPED_NOTE = /TRACKING|SHIPPER|AWB|shipped|manifest/i;

const digits = (s: unknown) => String(s ?? '').replace(/\D/g, '').slice(-10);

export async function findOrderForCustomer(
  orderId: number,
  email: string,
  phone: string
): Promise<WCOrder | null> {
  if (!Number.isInteger(orderId) || orderId <= 0) return null;
  const order = await getOrder(orderId).catch(() => null);
  if (!order) return null;
  const emailOk = (order.billing?.email ?? '').trim().toLowerCase() === email.trim().toLowerCase();
  const phoneOk = digits(order.billing?.phone).length === 10 && digits(order.billing?.phone) === digits(phone);
  return emailOk && phoneOk ? order : null;
}

export async function addressEditState(
  order: WCOrder
): Promise<{ editable: boolean; reason?: string }> {
  if (!EDITABLE_STATUSES.includes(order.status)) {
    return {
      editable: false,
      reason:
        order.status === 'completed'
          ? 'This order has already been delivered or shipped.'
          : `This order is ${order.status}, so its address can't be changed.`,
    };
  }
  const notes = await wcGet<Array<{ note: string }>>(`/orders/${order.id}/notes`).catch(() => null);
  if (notes === null) return { editable: false, reason: 'Could not check shipping status, please try again.' };
  if (notes.some((n) => SHIPPED_NOTE.test(n.note))) {
    return {
      editable: false,
      reason: 'Your order has already been handed to the courier. Please contact us on WhatsApp to change the address.',
    };
  }
  return { editable: true };
}
