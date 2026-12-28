import { Star } from "lucide-react";

export interface StarRatingProps {
  rating: number;
  /** Accessible label, e.g. "4 of 5 stars". */
  label: string;
  size?: "sm" | "md";
}

/**
 * Read-only star display (P6-05): filled stars up to the rating, outlined
 * after. Rendered on the public course page and in the admin moderation
 * queue; the interactive star picker lives in the review form.
 */
export function StarRating({ rating, label, size = "sm" }: StarRatingProps) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  const dimension = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span
      className="inline-flex items-center gap-0.5"
      role="img"
      aria-label={label}
      data-testid="star-rating"
      data-rating={clamped}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          aria-hidden
          className={`${dimension} ${
            index < clamped ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
          }`}
        />
      ))}
    </span>
  );
}
