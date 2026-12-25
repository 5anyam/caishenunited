'use client';
// Cart nudges: the CAISHEN10 auto-coupon and progress towards the free gifts.
import { Gift, Tag } from 'lucide-react';
import { FREE_GIFT_MIN_COVER_QTY, FREE_GIFT_MIN_COVER_TOTAL, getFreeGiftStatus, MIN_ORDER_FOR_OFFERS } from '../lib/freeGifts';
import { AUTO_COUPON, validateCoupon } from '../lib/pricing';

type Item = { price: string; quantity: number; isMobileCover?: boolean };

export function autoCouponDiscount(subtotal: number): number {
  const v = validateCoupon(AUTO_COUPON, subtotal);
  return v.valid ? v.discount : 0;
}

const rupees = (n: number) => `₹${Math.ceil(n).toLocaleString('en-IN')}`;

export function CouponNudge({ subtotal }: { subtotal: number }) {
  const discount = autoCouponDiscount(subtotal);
  return (
    <div className="flex items-start gap-2 rounded-lg border border-[#9e734d]/30 bg-[#fdf6e9] p-3 text-xs text-[#5c4630]">
      <Tag className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#9e734d]" />
      {discount > 0 ? (
        <span>
          <b>{AUTO_COUPON}</b> applied automatically. You save <b>{rupees(discount)}</b> (10% off).
        </span>
      ) : (
        <span>
          Add <b>{rupees(MIN_ORDER_FOR_OFFERS - subtotal)}</b> more to get 10% off with <b>{AUTO_COUPON}</b>{' '}
          (applied automatically on orders of ₹{MIN_ORDER_FOR_OFFERS}+).
        </span>
      )}
    </div>
  );
}

export function FreeGiftProgress({ items }: { items: Item[] }) {
  const g = getFreeGiftStatus(items);
  // Whichever route is closer: cover value or number of covers.
  const progress = g.eligible
    ? 1
    : Math.min(1, Math.max(g.coverTotal / FREE_GIFT_MIN_COVER_TOTAL, g.coverQty / FREE_GIFT_MIN_COVER_QTY));
  const moreValue = FREE_GIFT_MIN_COVER_TOTAL - g.coverTotal;
  const moreQty = FREE_GIFT_MIN_COVER_QTY - g.coverQty;

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
      <div className="mb-2 flex items-start gap-2">
        <Gift className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
        <span>
          {g.eligible ? (
            <>
              <b>Free gifts unlocked!</b> Premium Sticky Pad + Cable Protector (worth ₹250) will be added to your order.
            </>
          ) : g.coverQty === 0 ? (
            <>
              Add phone covers worth ₹{FREE_GIFT_MIN_COVER_TOTAL}+ (or any {FREE_GIFT_MIN_COVER_QTY} covers) to get{' '}
              <b>free gifts worth ₹250</b>.
            </>
          ) : (
            <>
              Add <b>{rupees(moreValue)}</b> more in covers or <b>{moreQty} more cover</b> to get{' '}
              <b>free gifts worth ₹250</b>.
            </>
          )}
        </span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-emerald-100"
        role="progressbar"
        aria-label="Progress towards free gifts"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
