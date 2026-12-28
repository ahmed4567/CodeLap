"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { adminDeleteEnrollmentAction } from "@/actions/admin-enrollments";
import { Button } from "@/components/ui/button";

export interface EnrollmentDeleteActionProps {
  enrollmentId: string;
  userName: string;
  courseTitle: string;
}

/**
 * Delete enrollment control (P6-06) with a two-step confirm: removing the
 * enrollment also removes the user's access, their progress, and the
 * recorded payment — the operator's lever when a purchase was recorded in
 * error. All authorization lives in the server action.
 */
export function EnrollmentDeleteAction({
  enrollmentId,
  userName,
  courseTitle,
}: EnrollmentDeleteActionProps) {
  const t = useTranslations("Admin.enrollments");
  const locale = useLocale();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    const result = await adminDeleteEnrollmentAction(enrollmentId);
    setPending(false);
    setConfirming(false);
    if (result.ok) {
      router.push(`/${locale}/admin/enrollments`);
      router.refresh();
    } else {
      setError(t(`errors.${result.error}`));
    }
  }

  return (
    <div className="grid gap-3" data-testid="admin-enrollment-delete-action">
      <p className="text-muted-foreground text-sm">{t("deleteHelp")}</p>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">
            {t("deleteConfirm", { user: userName, course: courseTitle })}
          </span>
          <Button
            type="button"
            variant="destructive"
            onClick={remove}
            disabled={pending}
            data-testid="admin-enrollment-delete-confirm"
          >
            {pending ? t("deleting") : t("deleteYes")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setConfirming(false)}
            disabled={pending}
          >
            {t("deleteNo")}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="destructive"
          onClick={() => setConfirming(true)}
          data-testid="admin-enrollment-delete"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("deleteEnrollment")}
        </Button>
      )}
      {error ? (
        <span
          className="text-destructive text-sm font-medium"
          data-testid="admin-enrollment-delete-error"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}
