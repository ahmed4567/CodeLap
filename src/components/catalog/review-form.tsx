"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";

import { submitReviewAction } from "@/actions/reviews";
import { Button } from "@/components/ui/button";

export interface ReviewFormProps {
  courseId: string;
  /** Prefill for the edit variant (the author's current review). */
  initial?: { rating: number; comment: string };
}

/**
 * Review submission / edit form (P6-05, APP_SPEC §12). Star rating +
 * comment; the server action re-validates bounds and length, checks the
 * enrollment (decision D-05: enrolled learners only), and stores the review
 * as PENDING — an edit of an APPROVED review also resets to PENDING for
 * re-moderation. The form itself holds no access logic.
 */
export function ReviewForm({ courseId, initial }: ReviewFormProps) {
  const t = useTranslations("Reviews");
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<
    { ok: true; text: string } | { ok: false; text: string } | null
  >(null);

  const editing = initial !== undefined;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const result = await submitReviewAction(courseId, rating, comment);
    setPending(false);
    if (result.ok) {
      setMessage({
        ok: true,
        text: t(result.outcome === "updated" ? "submittedUpdated" : "submittedCreated"),
      });
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" data-testid="review-form">
      <div>
        <span className="mb-1 block text-sm font-medium">{t("ratingLabel")}</span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label={t("ratingLabel")}>
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={t("starLabel", { count: value })}
              onClick={() => setRating(value)}
              className="focus-visible:ring-ring rounded-md p-1 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:outline-none"
              data-testid={`review-star-${value}`}
            >
              <Star
                aria-hidden
                className={`h-6 w-6 ${
                  value <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="review-comment" className="mb-1 block text-sm font-medium">
          {t("commentLabel")}
        </label>
        <textarea
          id="review-comment"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          required
          maxLength={2000}
          rows={4}
          placeholder={t("commentPlaceholder")}
          className="bg-background placeholder:text-muted-foreground focus-visible:ring-ring border-input flex min-h-20 w-full rounded-md border px-3 py-2 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>

      <Button type="submit" disabled={pending || rating === 0} data-testid="review-submit">
        {pending ? t("saving") : editing ? t("update") : t("submit")}
      </Button>

      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "rounded-md bg-emerald-500/10 p-2 text-sm text-emerald-700 dark:text-emerald-400"
              : "bg-destructive/10 text-destructive rounded-md p-2 text-sm"
          }
          data-testid={message.ok ? "review-submitted" : "review-error"}
        >
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
