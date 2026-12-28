"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ThumbsUp } from "lucide-react";

import { voteHelpfulAction } from "@/actions/reviews";
import { Button } from "@/components/ui/button";

export interface HelpfulVoteButtonProps {
  reviewId: string;
  helpfulCount: number;
  viewerVoted: boolean;
}

/**
 * Helpful-vote toggle on a published review (APP_SPEC §12). One vote per
 * user per review — a second press removes it (the server toggles via the
 * unique constraint). The author never sees their own review's button.
 */
export function HelpfulVoteButton({
  reviewId,
  helpfulCount,
  viewerVoted,
}: HelpfulVoteButtonProps) {
  const t = useTranslations("Reviews");
  const [state, setState] = useState({ voted: viewerVoted, count: helpfulCount });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setPending(true);
    setError(null);
    const result = await voteHelpfulAction(reviewId);
    setPending(false);
    if (result.ok) {
      setState((current) => ({
        voted: result.voted === "added",
        count: current.count + (result.voted === "added" ? 1 : -1),
      }));
    } else {
      setError(t(`errors.${result.error}`));
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={toggle}
        disabled={pending}
        aria-pressed={state.voted}
        aria-label={t("helpfulAria")}
        className={state.voted ? "text-primary" : undefined}
        data-testid="review-helpful"
        data-voted={state.voted ? "true" : undefined}
      >
        <ThumbsUp aria-hidden className="h-4 w-4" />
        {state.voted ? t("helpfulVoted") : t("helpful")}
        {state.count > 0 ? (
          <span className="tabular-nums" data-testid="review-helpful-count">
            {state.count}
          </span>
        ) : null}
      </Button>
      {error ? (
        <span className="text-destructive text-xs" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
