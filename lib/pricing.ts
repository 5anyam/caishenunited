// Pricing rules shared by the checkout page (display) and /api/checkout (the
// server re-computes everything from WooCommerce prices; the browser's numbers
// are never trusted).
import { MIN_ORDER_FOR_OFFERS } from './freeGifts';

// Extra charge added to every COD order, in rupees.
export const COD_FEE = 100;

// Store prices include GST. WooCommerce expects line totals without it and adds
// it back. Keep in sync with WooCommerce > Settings > Tax (18%, all India).
export const GST_RATE = 0.18;

export type PaymentMethod = 'online' | 'cod';

export function validateCoupon(
  code: string,
  subtotal: number
): { valid: boolean; code: string; discount: number; message: string } {
  const upper = code.toUpperCase().trim();
  if (subtotal < MIN_ORDER_FOR_OFFERS) {
    return {
      valid: false,
      code: upper,
      discount: 0,
      message: `Coupons are valid on orders of ₹${MIN_ORDER_FOR_OFFERS} or more`,
    };
  }
  if (upper === 'CAISHEN10') {
    return { valid: true, code: upper, discount: Math.round(subtotal * 0.1), message: '10% discount applied' };
  }
  return { valid: false, code: upper, discount: 0, message: 'Invalid coupon code' };
}
