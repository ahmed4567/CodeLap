"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, CloudUpload, EyeOff } from "lucide-react";

import { adminSetCourseStatusAction } from "@/actions/admin-courses";
import { Button } from "@/components/ui/button";
import { allowedStatusTargets } from "@/lib/admin-course-policy";

export interface CourseStatusActionsProps {
  courseId: string;
  currentStatus: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

const BUTTONS = {
  PUBLISHED: { icon: CloudUpload, key: "publish" },
  DRAFT: { icon: EyeOff, key: "unpublish" },
  ARCHIVED: { icon: Archive, key: "archive" },
} as const;

/**
 * Publish / unpublish / archive controls (P6-03). Publication status is what
 * controls catalog visibility, and every button here renders only a policy-
 * allowed transition — but the client holds no authority: the server action
 * re-checks the ADMIN role and the transition rules on every call.
 */
export function CourseStatusActions({ courseId, currentStatus }: CourseStatusActionsProps) {
  const t = useTranslations("Admin.courses");
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<
    { ok: true; text: string } | { ok: false; text: string } | null
  >(null);

  async function setStatus(next: "DRAFT" | "PUBLISHED" | "ARCHIVED") {
    setPending(next);
    setMessage(null);
    const result = await adminSetCourseStatusAction(courseId, next);
    setPending(null);
    if (result.ok) {
      setMessage({ ok: true, text: t("statusChanged", { status: t(`statuses.${next}`) }) });
      router.refresh();
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  const targets = allowedStatusTargets(currentStatus);

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="admin-course-status-actions">
      {targets.map((target) => {
        const { icon: Icon, key } = BUTTONS[target];
        return (
          <Button
            key={target}
            type="button"
            variant="outline"
            onClick={() => setStatus(target)}
            disabled={pending !== null}
            data-testid={`admin-course-status-${key}`}
          >
            <Icon aria-hidden className="h-4 w-4" />
            {pending === target ? t(`${key}ing`) : t(key)}
          </Button>
        );
      })}
      {message ? (
        <span
          className={
            message.ok
              ? "text-sm font-medium text-green-600"
              : "text-destructive text-sm font-medium"
          }
          data-testid={message.ok ? "admin-course-status-ok" : "admin-course-status-error"}
        >
          {message.text}
        </span>
      ) : null}
    </div>
  );
}
