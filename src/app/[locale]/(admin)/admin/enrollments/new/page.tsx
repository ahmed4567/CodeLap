import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft } from "lucide-react";

import { EnrollmentCreateForm } from "@/components/admin/enrollment-create-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listEnrollableCourses, listEnrollableUsers } from "@/lib/admin-enrollments";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Grant course — Admin — CodeLap",
};

interface AdminEnrollmentNewPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Grant-course page (P6-06, decision D-01): payments are collected offline,
 * so this is the purchase-fulfillment path — an admin picks the learner, the
 * course, and records the offline payment that was collected. The form
 * itself is a client component; everything it sends is re-validated and
 * re-authorized by the server action before anything is written.
 */
export default async function AdminEnrollmentNewPage({
  params,
  searchParams,
}: AdminEnrollmentNewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.enrollments" });

  // ?userId= pre-selects the learner when arriving from the user detail page.
  const search = await searchParams;
  const rawUserId = Array.isArray(search.userId) ? search.userId[0] : search.userId;
  const defaultUserId =
    typeof rawUserId === "string" && rawUserId.length > 0 ? rawUserId : undefined;

  const [users, courses] = await Promise.all([listEnrollableUsers(), listEnrollableCourses()]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href="/admin/enrollments"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-enrollment-new-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToEnrollments")}
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-enrollment-new-title">
          {t("createTitle")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-enrollment-new-help">
          {t("createHelp")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t("createHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          {users.length === 0 || courses.length === 0 ? (
            <p className="text-muted-foreground text-sm" data-testid="admin-enrollment-new-empty">
              {users.length === 0 ? t("createNoUsers") : t("createNoCourses")}
            </p>
          ) : (
            <EnrollmentCreateForm users={users} courses={courses} defaultUserId={defaultUserId} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
