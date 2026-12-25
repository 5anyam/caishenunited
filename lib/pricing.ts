// Pricing rules shared by the checkout page (display) and /api/checkout (the
// server re-computes everything from WooCommerce prices; the browser's numbers
// are never trusted).
import { MIN_ORDER_FOR_OFFERS } from './freeGifts';
import type { WCCategoryRef } from './woocommerceApi';

// Extra charge added to every COD order, in rupees.
export const COD_FEE = 100;

// Store prices include GST. WooCommerce expects line totals without it and adds
// it back. Keep in sync with WooCommerce > Settings > Tax (18%, all India).
export const GST_RATE = 0.18;

// Charger protectors: every 2 of the same design make a "2 Pack" at 10% off.
// A leftover single piece is charged at the normal rate.
export const PACK_SIZE = 2;
export const PACK_DISCOUNT_PERCENT = 10;

export function isChargerProtectorProduct(categories?: WCCategoryRef[]): boolean {
  return (categories ?? []).some((c) => (c.slug ?? '').toLowerCase() === 'charger-covers');
}

type PricedLine = { price: string | number; quantity: number; isChargerProtector?: boolean };

// Rupees saved on this cart line by the pack offer (whole rupees).
export function packSaving({ price, quantity, isChargerProtector }: PricedLine): number {
  if (!isChargerProtector) return 0;
  const packedUnits = Math.floor(quantity / PACK_SIZE) * PACK_SIZE;
  return Math.round((Number(price) * packedUnits * PACK_DISCOUNT_PERCENT) / 100);
}

// What the customer pays for this cart line, before any coupon.
export function lineTotal(line: PricedLine): number {
  return Number(line.price) * line.quantity - packSaving(line);
}

// Applied automatically in the cart and at checkout once the order qualifies.
export const AUTO_COUPON = 'CAISHEN10';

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
