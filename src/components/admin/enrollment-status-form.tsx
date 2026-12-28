"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { adminSetEnrollmentStatusAction } from "@/actions/admin-enrollments";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ADMIN_ENROLLMENT_STATUSES } from "@/lib/validations/admin-enrollments";

export interface EnrollmentStatusFormProps {
  enrollmentId: string;
  currentStatus: "ACTIVE" | "COMPLETED";
}

/**
 * Enrollment status override (P6-06): the completion rules engine (P4-03)
 * stays the automatic path; this is the admin lever for the offline world —
 * marking a purchase-completed course, or reopening one. The action
 * re-authorizes ADMIN and stamps/clears completedAt server-side.
 */
export function EnrollmentStatusForm({ enrollmentId, currentStatus }: EnrollmentStatusFormProps) {
  const t = useTranslations("Admin.enrollments");
  const router = useRouter();

  async function submit(_prevState: { ok: boolean } | null, formData: FormData) {
    const result = await adminSetEnrollmentStatusAction(
      formData.get("enrollmentId"),
      formData.get("status"),
    );
    if (result.ok) {
      router.refresh();
    }
    return result;
  }

  const [state, formAction, isPending] = useActionState(submit, null);

  const selectClass =
    "h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

  return (
    <form action={formAction} className="grid gap-4" data-testid="admin-enrollment-status-form">
      <input type="hidden" name="enrollmentId" value={enrollmentId} />

      <div className="grid gap-2">
        <Label htmlFor="admin-enrollment-status">{t("statusFormLabel")}</Label>
        <select
          id="admin-enrollment-status"
          name="status"
          defaultValue={currentStatus}
          className={selectClass}
          data-testid="admin-enrollment-status-select"
        >
          {ADMIN_ENROLLMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`statuses.${status}`)}
            </option>
          ))}
        </select>
        <p className="text-muted-foreground text-xs">{t("statusFormHelp")}</p>
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending} data-testid="admin-enrollment-status-save">
          {isPending ? t("saving") : t("save")}
        </Button>
        {state ? (
          state.ok ? (
            <span
              className="text-sm font-medium text-green-600"
              data-testid="admin-enrollment-status-save-ok"
            >
              {t("savedOk")}
            </span>
          ) : (
            <span
              className="text-destructive text-sm font-medium"
              data-testid="admin-enrollment-status-save-error"
            >
              {t(`errors.${state.error}`)}
            </span>
          )
        ) : null}
      </div>
    </form>
  );
}
