import { Star } from "lucide-react";
import { plural } from "@/lib/format";

/** Five stars, filled to the rating rounded to the nearest star. */
export function Stars({ rating, size = "sm" }: { rating: number; size?: "sm" | "md" }) {
  const filled = Math.round(rating);
  const cls = size === "md" ? "size-5" : "size-4";
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={`${rating.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`${cls} ${i <= filled ? "fill-amber text-amber" : "fill-surface-sunken text-line-strong"}`}
          aria-hidden
        />
      ))}
    </span>
  );
}

/** "★ 4.8 · 12 reviews", or nothing when there are none. */
export function RatingSummary({
  rating,
  count,
  className = "",
}: {
  rating: number | null;
  count: number;
  className?: string;
}) {
  if (!count || rating === null) return null;
  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold text-ink ${className}`}>
      <Star className="size-4 fill-amber text-amber" aria-hidden />
      {rating.toFixed(1)}
      <span className="font-normal text-muted">· {plural(count, "review")}</span>
    </span>
  );
}

/** The average of a list of ratings, or null for none. */
export function averageRating(ratings: number[]): number | null {
  return ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
}
