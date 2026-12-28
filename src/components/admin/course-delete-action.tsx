"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

import { adminDeleteCourseAction } from "@/actions/admin-courses";
import { Button } from "@/components/ui/button";

export interface CourseDeleteActionProps {
  courseId: string;
  title: string;
  /** Courses with enrollments can never be deleted — hint rendered inline. */
  enrollmentCount: number;
}

/**
 * Delete course control (P6-03) with a two-step confirm. Deleting cascades
 * the curriculum, quizzes, wishlist entries — and would erase learner data
 * and the payment ledger, so the server refuses while any enrollment exists;
 * the operator archives instead.
 */
export function CourseDeleteAction({
  courseId,
  title,
  enrollmentCount,
}: CourseDeleteActionProps) {
  const t = useTranslations("Admin.courses");
  const locale = useLocale();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    const result = await adminDeleteCourseAction(courseId);
    setPending(false);
    setConfirming(false);
    if (result.ok) {
      router.push(`/${locale}/admin/courses`);
      router.refresh();
    } else {
      setError(t(`errors.${result.error}`));
    }
  }

  return (
    <div className="grid gap-3" data-testid="admin-course-delete-action">
      <p className="text-muted-foreground text-sm">{t("deleteHelp")}</p>
      {enrollmentCount > 0 ? (
        <p className="text-sm font-medium" data-testid="admin-course-delete-blocked">
          {t("deleteBlocked", { count: enrollmentCount })}
        </p>
      ) : confirming ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm font-medium">{t("deleteConfirm", { course: title })}</span>
          <Button
            type="button"
            variant="destructive"
            onClick={remove}
            disabled={pending}
            data-testid="admin-course-delete-confirm"
          >
            {pending ? t("deleting") : t("deleteYes")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
            {t("deleteNo")}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="destructive"
          onClick={() => setConfirming(true)}
          data-testid="admin-course-delete"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
          {t("deleteCourse")}
        </Button>
      )}
      {error ? (
        <span
          className="text-destructive text-sm font-medium"
          data-testid="admin-course-delete-error"
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}
