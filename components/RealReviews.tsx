'use client';
// Approved WooCommerce reviews from real customers, newest first.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';

interface RecentReview {
  id: number;
  reviewer: string;
  review: string;
  rating: number;
  product_name: string;
  product_id: number;
}

export default function RealReviews() {
  const [reviews, setReviews] = useState<RecentReview[] | null>(null);

  useEffect(() => {
    fetch('/api/reviews?recent=1')
      .then((r) => (r.ok ? r.json() : []))
      .then((d: RecentReview[]) => setReviews(Array.isArray(d) ? d : []))
      .catch(() => setReviews([]));
  }, []);

  if (reviews === null) return <div className="h-48" />;
  if (reviews.length === 0) {
    return (
      <p className="px-4 text-center text-sm text-gray-400">
        Bought from us? Share your review on the product page.
      </p>
    );
  }

  return (
    <div className="flex snap-x gap-6 overflow-x-auto px-4 pb-4 md:flex-wrap md:justify-center md:overflow-visible">
      {reviews.map((r) => (
        <div
          key={r.id}
          className="w-[300px] flex-shrink-0 snap-start rounded-2xl border border-[#9e734d]/20 bg-gradient-to-br from-[#1a1a1a] to-[#0a0a0a] p-6"
        >
          <div className="mb-3 flex items-center gap-1" aria-label={`${r.rating} out of 5 stars`}>
            {[...Array(5)].map((_, i) => (
              <Star
                key={i}
                className={`h-4 w-4 ${i < r.rating ? 'fill-[#9e734d] text-[#9e734d]' : 'text-gray-600'}`}
              />
            ))}
          </div>
          <p className="mb-4 text-sm leading-relaxed text-gray-300">{r.review}</p>
          <div className="flex items-center justify-between gap-3 border-t border-[#9e734d]/10 pt-4">
            <p className="text-sm font-medium text-white">{r.reviewer}</p>
            <Link href={`/product/${r.product_id}`} className="line-clamp-2 text-right text-xs font-medium text-[#9e734d] hover:underline">
              {r.product_name}
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}
