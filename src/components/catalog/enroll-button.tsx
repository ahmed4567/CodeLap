"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";

import { enrollAction } from "@/actions/enrollment";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export interface EnrollButtonProps {
  courseId: string;
  courseSlug: string;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  enrolled: boolean;
  signedIn: boolean;
}

/**
 * Enrollment button (P2-05). Calls the server action and refreshes the
 * route so the server-rendered state (badge, curriculum locks) stays the
 * source of truth; the button itself holds no access logic.
 */
export function EnrollButton({
  courseId,
  courseSlug,
  pricingModel,
  enrolled,
  signedIn,
}: EnrollButtonProps) {
  const t = useTranslations("CourseDetails");
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (enrolled) {
    return (
      <Button size="lg" variant="secondary" disabled data-testid="enrolled-state">
        {t("enrolledLabel")}
      </Button>
    );
  }

  if (!signedIn) {
    return (
      <Button size="lg" asChild data-testid="enroll-login-required">
        <Link href="/login">
          <LogIn aria-hidden className="h-4 w-4" />
          {t("enrollSignInFirst")}
        </Link>
      </Button>
    );
  }

  if (pricingModel !== "FREE") {
    return (
      <Button size="lg" variant="secondary" disabled data-testid="enroll-paid-locked">
        {t("enrollPaidUnavailable")}
      </Button>
    );
  }

  function handleEnroll() {
    startTransition(async () => {
      const result = await enrollAction(courseId);
      if (result.ok) {
        router.refresh();
      } else {
        // Surface the server-side rejection on the page (server-rendered
        // message), keeping the client free of access logic.
        const params = new URLSearchParams({ enrollError: result.error });
        router.push(`/${locale}/courses/${courseSlug}?${params.toString()}`);
        router.refresh();
      }
    });
  }

  return (
    <Button size="lg" onClick={handleEnroll} disabled={isPending} data-testid="enroll-button">
      {isPending ? t("enrolling") : t("enrollButton")}
    </Button>
  );
}
