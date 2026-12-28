"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, Trash2, X } from "lucide-react";

import { adminDeleteReviewAction, adminModerateReviewAction } from "@/actions/admin-reviews";
import { Button } from "@/components/ui/button";

export interface ReviewDecisionActionsProps {
  reviewId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
}

/**
 * Approve / reject / delete controls for the moderation queue (P6-05, spec
 * §14). Approve and reject are reversible (both directions are policy-valid
 * transitions), so a single click suffices; delete is destructive and takes
 * a two-step confirm. The buttons render only meaningful targets, but the
 * client holds no authority — the server action re-checks the ADMIN role and
 * the same-status no-op on every call.
 */
export function ReviewDecisionActions({ reviewId, status }: ReviewDecisionActionsProps) {
  const t = useTranslations("Admin.reviews");
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [message, setMessage] = useState<
    { ok: true; text: string } | { ok: false; text: string } | null
  >(null);

  async function moderate(decision: "APPROVED" | "REJECTED") {
    setPending(decision);
    setMessage(null);
    const result = await adminModerateReviewAction(reviewId, decision);
    setPending(null);
    if (result.ok) {
      setMessage({
        ok: true,
        text: t("decisionApplied", { decision: t(`statuses.${result.status}`) }),
      });
      router.refresh();
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  async function remove() {
    setPending("DELETE");
    setMessage(null);
    const result = await adminDeleteReviewAction(reviewId);
    setPending(null);
    setConfirmingDelete(false);
    if (result.ok) {
      setMessage({ ok: true, text: t("deleted") });
      router.refresh();
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="admin-review-actions">
      {status !== "APPROVED" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => moderate("APPROVED")}
          disabled={pending !== null}
          className="border-emerald-600 text-emerald-700 hover:bg-emerald-600/10 dark:text-emerald-400"
          data-testid="admin-review-approve"
        >
          <Check aria-hidden className="h-4 w-4" />
          {pending === "APPROVED" ? t("approving") : t("approve")}
        </Button>
      ) : null}
      {status !== "REJECTED" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => moderate("REJECTED")}
          disabled={pending !== null}
          className="border-destructive text-destructive hover:bg-destructive/10"
          data-testid="admin-review-reject"
        >
          <X aria-hidden className="h-4 w-4" />
          {pending === "REJECTED" ? t("rejecting") : t("reject")}
        </Button>
      ) : null}

      {confirmingDelete ? (
        <>
          <span className="text-destructive text-xs font-medium">{t("deleteConfirm")}</span>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={remove}
            disabled={pending !== null}
            data-testid="admin-review-delete-confirm"
          >
            {pending === "DELETE" ? t("deleting") : t("delete")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setConfirmingDelete(false)}
            disabled={pending !== null}
          >
            ✕
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setConfirmingDelete(true)}
          disabled={pending !== null}
          className="text-muted-foreground hover:text-destructive"
          aria-label={t("delete")}
          data-testid="admin-review-delete"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
        </Button>
      )}

      {message ? (
        <span
          className={
            message.ok
              ? "text-sm font-medium text-emerald-600 dark:text-emerald-400"
              : "text-destructive text-sm font-medium"
          }
          data-testid={message.ok ? "admin-review-action-ok" : "admin-review-action-error"}
        >
          {message.text}
        </span>
      ) : null}
    </div>
  );
}
