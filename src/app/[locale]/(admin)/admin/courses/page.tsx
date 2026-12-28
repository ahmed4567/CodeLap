import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowRight, Plus } from "lucide-react";

import { CoursesFilters } from "@/components/admin/courses-filters";
import { CoursesPagination } from "@/components/admin/courses-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listCategoryOptions } from "@/lib/admin-categories";
import { listAdminCourses } from "@/lib/admin-courses";
import { requireRoleOrRedirect } from "@/lib/guards";
import { parseAdminCoursesQuery } from "@/lib/validations/admin-courses";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Courses — Admin — CodeLap",
};

interface AdminCoursesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function statusBadgeVariant(status: string): "default" | "outline" | "secondary" {
  if (status === "PUBLISHED") return "default";
  if (status === "DRAFT") return "outline";
  return "secondary";
}

/**
 * Admin courses list (P6-03, spec §14.3): search, category/status/pricing
 * filters, sort, pagination — all server-rendered from validated URL query
 * params. The (admin) layout guards ADMIN on every request; the page
 * re-checks as defense in depth.
 */
export default async function AdminCoursesPage({ params, searchParams }: AdminCoursesPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.courses" });

  const query = parseAdminCoursesQuery(await searchParams);
  const [listing, categories] = await Promise.all([
    listAdminCourses(query),
    listCategoryOptions(),
  ]);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-courses-title">
            {t("title")}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-courses-count">
            {t("resultCount", { count: listing.total })}
          </p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/courses/new" data-testid="admin-courses-new">
            <Plus aria-hidden className="h-4 w-4" />
            {t("newCourse")}
          </Link>
        </Button>
      </div>

      <CoursesFilters locale={locale} query={query} categories={categories} />

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="admin-courses-empty">
          {t("noResults")}
        </p>
      ) : (
        <div
          className="bg-card mt-6 overflow-x-auto rounded-lg border"
          data-testid="admin-courses-table"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/40 text-start">
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCourse")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCategory")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colLevel")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colPricing")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colStatus")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colEnrollments")}
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  {t("colCreated")}
                </th>
                <th scope="col" className="px-4 py-3 text-end font-medium">
                  <span className="sr-only">{t("view")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {listing.items.map((course) => (
                <tr key={course.id} className="border-b last:border-0" data-testid="admin-course-row">
                  <td className="px-4 py-3">
                    <div className="flex min-w-0 flex-col">
                      <Link
                        href={`/admin/courses/${course.id}`}
                        className="font-medium hover:underline"
                        data-testid={`admin-course-link-${course.slug}`}
                      >
                        {course.title}
                      </Link>
                      <span className="text-muted-foreground truncate text-xs">
                        /{course.slug}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" data-testid="admin-course-category">
                      {course.category.name}
                    </Badge>
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {t(`levels.${course.level}`)}
                    <span className="text-muted-foreground/60"> · </span>
                    {t(`languages.${course.language}`)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap" data-testid="admin-course-pricing">
                    {course.pricingModel === "FREE"
                      ? t("pricing.FREE")
                      : `${course.currency ?? "USD"} ${course.price?.toFixed(2) ?? "—"}`}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={statusBadgeVariant(course.status)}
                      data-testid="admin-course-status"
                    >
                      {t(`statuses.${course.status}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    {course.enrollmentCount}
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      · {course.sectionCount} {t("sectionsUnit")}
                    </span>
                  </td>
                  <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {dateFormat.format(course.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <Link
                      href={`/admin/courses/${course.id}`}
                      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm font-medium"
                      aria-label={`${t("view")} ${course.title}`}
                    >
                      {t("view")}
                      <ArrowRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8">
        <CoursesPagination
          locale={locale}
          query={query}
          page={listing.page}
          pageCount={listing.pageCount}
        />
      </div>
    </div>
  );
}
