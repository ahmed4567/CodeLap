"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";

import { deleteMyReviewAction } from "@/actions/reviews";
import { Button } from "@/components/ui/button";

/**
 * Delete-my-review control (P6-05): the author removes their own review from
 * the course page. Two-step confirm; the server action re-checks ownership.
 */
export function DeleteReviewButton({ courseId }: { courseId: string }) {
  const t = useTranslations("Reviews");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    const result = await deleteMyReviewAction(courseId);
    setPending(false);
    if (result.ok) {
      setMessage(t("deleted"));
      router.refresh();
    } else {
      setMessage(t(`errors.${result.error}`));
    }
    setConfirming(false);
  }

  return (
    <span className="inline-flex items-center gap-2" data-testid="review-delete">
      {confirming ? (
        <>
          <span className="text-destructive text-sm font-medium">{t("deleteConfirm")}</span>
          <Button type="button" variant="destructive" size="sm" onClick={remove} disabled={pending}>
            {pending ? "…" : t("delete")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            ✕
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setConfirming(true)}
          className="text-muted-foreground hover:text-destructive"
          data-testid="review-delete-start"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("delete")}
        </Button>
      )}
      {message ? <span className="text-muted-foreground text-xs">{message}</span> : null}
    </span>
  );
}
