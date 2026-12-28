"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Undo2 } from "lucide-react";

import { adminRefundPaymentAction } from "@/actions/admin-enrollments";
import { Button } from "@/components/ui/button";

export interface PaymentRefundActionProps {
  enrollmentId: string;
  /** Disabled when there is no PAID payment to refund. */
  canRefund: boolean;
  alreadyRefunded: boolean;
}

/**
 * Refund control (P6-06): two-step confirm so the destructive click is never
 * accidental. The server action re-checks the ADMIN role and the payment
 * state — a refunded payment cannot be refunded twice.
 */
export function PaymentRefundAction({
  enrollmentId,
  canRefund,
  alreadyRefunded,
}: PaymentRefundActionProps) {
  const t = useTranslations("Admin.enrollments");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refund() {
    setPending(true);
    setError(null);
    const result = await adminRefundPaymentAction(enrollmentId);
    setPending(false);
    setConfirming(false);
    if (result.ok) {
      router.refresh();
    } else {
      setError(t(`errors.${result.error}`));
    }
  }

  if (alreadyRefunded) {
    return (
      <p className="text-muted-foreground text-sm" data-testid="admin-payment-refunded-note">
        {t("alreadyRefundedNote")}
      </p>
    );
  }

  if (!canRefund) {
    return (
      <p className="text-muted-foreground text-sm" data-testid="admin-payment-none-note">
        {t("noPaymentNote")}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="admin-payment-refund-action">
      {confirming ? (
        <>
          <span className="text-sm font-medium">{t("refundConfirm")}</span>
          <Button
            type="button"
            variant="destructive"
            onClick={refund}
            disabled={pending}
            data-testid="admin-payment-refund-confirm"
          >
            {pending ? t("refunding") : t("refundYes")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            {t("refundNo")}
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => setConfirming(true)}
          data-testid="admin-payment-refund"
        >
          <Undo2 aria-hidden className="h-4 w-4" />
          {t("refund")}
        </Button>
      )}
      {error ? (
        <span
          className="text-destructive text-sm font-medium"
          data-testid="admin-payment-refund-error"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}
