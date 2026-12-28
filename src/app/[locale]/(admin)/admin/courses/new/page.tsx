import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft } from "lucide-react";

import { CourseForm } from "@/components/admin/course-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listCategoryOptions } from "@/lib/admin-categories";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "New course — Admin — CodeLap",
};

interface AdminCourseNewPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * Create-course page (P6-03, spec §14.3). New courses always start DRAFT;
 * publishing is a separate, audited decision on the course detail page.
 */
export default async function AdminCourseNewPage({ params }: AdminCourseNewPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.courses" });

  const categories = await listCategoryOptions();

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href="/admin/courses"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-course-new-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToCourses")}
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-course-new-title">
          {t("createTitle")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("createHelp")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">{t("createHeading")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CourseForm mode="create" categories={categories} />
        </CardContent>
      </Card>
    </div>
  );
}
