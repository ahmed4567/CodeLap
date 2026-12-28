"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { adminUpsertPaymentAction } from "@/actions/admin-enrollments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAYMENT_METHODS } from "@/lib/validations/admin-enrollments";

export interface PaymentFormExisting {
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  paidAt: Date;
}

export interface PaymentFormProps {
  enrollmentId: string;
  /** Existing payment values; null when recording the first payment. */
  existing: PaymentFormExisting | null;
  /** The course price as the suggested amount for new records. */
  suggestedAmount: number | null;
}

/**
 * Record / edit the offline payment of an enrollment (P6-06). Rendering only:
 * the server action re-authorizes ADMIN, re-validates the amount, method,
 * reference, note, and collection date, and never trusts the client for any
 * of it.
 */
export function PaymentForm({ enrollmentId, existing, suggestedAmount }: PaymentFormProps) {
  const t = useTranslations("Admin.enrollments");
  const router = useRouter();

  const [amount, setAmount] = useState(
    existing
      ? existing.amount.toFixed(2)
      : suggestedAmount !== null
        ? suggestedAmount.toFixed(2)
        : "",
  );
  const [method, setMethod] = useState(existing?.method ?? "BANK_TRANSFER");
  const [paidAt, setPaidAt] = useState((existing?.paidAt ?? new Date()).toISOString().slice(0, 10));

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const result = await adminUpsertPaymentAction(enrollmentId, {
      amount: String(formData.get("amount") ?? ""),
      method: String(formData.get("method") ?? ""),
      reference: String(formData.get("reference") ?? ""),
      note: String(formData.get("note") ?? ""),
      paidAt: String(formData.get("paidAt") ?? ""),
    });
    if (result.ok) {
      // Server data is the source of truth — refetch the route.
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form action={formAction} className="grid gap-4" data-testid="admin-payment-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="admin-edit-payment-amount">{t("amountLabel")}</Label>
          <Input
            id="admin-edit-payment-amount"
            name="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
            inputMode="decimal"
            autoComplete="off"
            data-testid="admin-edit-payment-amount-input"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="admin-edit-payment-method">{t("methodLabel")}</Label>
          <select
            id="admin-edit-payment-method"
            name="method"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            className={selectClass}
            data-testid="admin-edit-payment-method-select"
          >
            {PAYMENT_METHODS.map((item) => (
              <option key={item} value={item}>
                {t(`methods.${item}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="admin-edit-payment-reference">{t("referenceLabel")}</Label>
          <Input
            id="admin-edit-payment-reference"
            name="reference"
            defaultValue={existing?.reference ?? ""}
            maxLength={64}
            autoComplete="off"
            placeholder={t("referencePlaceholder")}
            data-testid="admin-edit-payment-reference-input"
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="admin-edit-payment-date">{t("paidAtLabel")}</Label>
          <Input
            id="admin-edit-payment-date"
            name="paidAt"
            type="date"
            value={paidAt}
            onChange={(event) => setPaidAt(event.target.value)}
            required
            data-testid="admin-edit-payment-date-input"
          />
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="admin-edit-payment-note">{t("noteLabel")}</Label>
          <Input
            id="admin-edit-payment-note"
            name="note"
            defaultValue={existing?.note ?? ""}
            maxLength={500}
            autoComplete="off"
            placeholder={t("notePlaceholder")}
            data-testid="admin-edit-payment-note-input"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending} data-testid="admin-payment-save">
          {isPending ? t("saving") : existing ? t("savePayment") : t("recordPaymentSubmit")}
        </Button>
        {state ? (
          state.ok ? (
            <span
              className="text-sm font-medium text-green-600"
              data-testid="admin-payment-save-ok"
            >
              {t("savedOk")}
            </span>
          ) : (
            <span
              className="text-destructive text-sm font-medium"
              data-testid="admin-payment-save-error"
            >
              {t(`errors.${state.error}`)}
            </span>
          )
        ) : null}
      </div>
    </form>
  );
}
