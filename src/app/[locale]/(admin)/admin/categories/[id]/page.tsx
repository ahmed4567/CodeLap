import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, BookOpen } from "lucide-react";
import { notFound } from "next/navigation";

import { CategoryDeleteAction } from "@/components/admin/category-delete-action";
import { CategoryForm } from "@/components/admin/category-form";
import { StatCard } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminCategoryDetail } from "@/lib/admin-categories";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Category — Admin",
};

interface AdminCategoryDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

/**
 * Admin category detail (P6-03, spec §14.4): identity, the courses assigned
 * to it, the edit form, and guarded deletion (a category with courses can
 * never be deleted — reassign or archive them first). Every mutation is
 * re-authorized in the server action.
 */
export default async function AdminCategoryDetailPage({ params }: AdminCategoryDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.categories" });

  const category = await getAdminCategoryDetail(id);
  if (!category) notFound();

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  function courseStatusBadgeVariant(status: string): "default" | "outline" | "secondary" {
    if (status === "PUBLISHED") return "default";
    if (status === "DRAFT") return "outline";
    return "secondary";
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <Link
        href="/admin/categories"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-category-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToCategories")}
      </Link>

      {/* Identity header */}
      <div className="flex flex-wrap items-start gap-4" data-testid="admin-category-header">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-category-name">
            {category.name}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">/{category.slug}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {category.isFeatured ? (
              <Badge variant="secondary" data-testid="admin-category-detail-featured">
                {t("featured")}
              </Badge>
            ) : null}
            <Badge variant="outline" data-testid="admin-category-detail-order">
              {t("orderBadge", { order: category.orderIndex })}
            </Badge>
          </div>
          {category.description ? (
            <p className="text-muted-foreground mt-3 max-w-2xl text-sm">{category.description}</p>
          ) : null}
          <p className="text-muted-foreground mt-2 text-sm">
            {t("createdLabel", { date: dateFormat.format(category.createdAt) })}
          </p>
        </div>
      </div>

      {/* Stats */}
      <ul
        className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
        data-testid="admin-category-stats-grid"
      >
        <li>
          <StatCard
            label={t("statCourses")}
            value={String(category.courseCount)}
            Icon={BookOpen}
            footnotes={[]}
            testid="admin-category-stat-courses"
          />
        </li>
        <li>
          <StatCard
            label={t("statFeatured")}
            value={category.isFeatured ? t("yes") : t("no")}
            Icon={BookOpen}
            footnotes={[]}
            testid="admin-category-stat-featured"
          />
        </li>
        <li>
          <StatCard
            label={t("statOrder")}
            value={String(category.orderIndex)}
            Icon={BookOpen}
            footnotes={[]}
            testid="admin-category-stat-order"
          />
        </li>
      </ul>

      {/* Management panels */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="admin-category-edit-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-category-edit-heading">
                {t("editHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CategoryForm
                mode="edit"
                categoryId={category.id}
                initial={{
                  name: category.name,
                  slug: category.slug,
                  description: category.description,
                  isFeatured: category.isFeatured,
                  orderIndex: category.orderIndex,
                }}
              />
            </CardContent>
          </Card>
        </section>

        <div className="grid content-start gap-4">
          {/* Courses assigned */}
          <section aria-labelledby="admin-category-courses-heading">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium" id="admin-category-courses-heading">
                  {t("coursesHeading")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {category.courses.length === 0 ? (
                  <p
                    className="text-muted-foreground text-sm"
                    data-testid="admin-category-courses-empty"
                  >
                    {t("coursesEmpty")}
                  </p>
                ) : (
                  <ul className="grid gap-2" data-testid="admin-category-courses-list">
                    {category.courses.map((course) => (
                      <li
                        key={course.id}
                        className="flex items-center justify-between gap-2 text-sm"
                      >
                        <Link
                          href={`/admin/courses/${course.id}`}
                          className="font-medium hover:underline"
                        >
                          {course.title}
                        </Link>
                        <Badge variant={courseStatusBadgeVariant(course.status)}>
                          {t(`courseStatuses.${course.status}`)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {category.courseCount > category.courses.length ? (
                  <p className="text-muted-foreground mt-3 text-xs">
                    {t("coursesMore", { count: category.courseCount - category.courses.length })}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </section>

          {/* Danger zone */}
          <section aria-labelledby="admin-category-danger-heading">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium" id="admin-category-danger-heading">
                  {t("dangerHeading")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CategoryDeleteAction
                  categoryId={category.id}
                  name={category.name}
                  courseCount={category.courseCount}
                />
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
