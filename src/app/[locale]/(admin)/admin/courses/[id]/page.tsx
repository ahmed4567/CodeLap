import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, BookOpen, ClipboardList, ExternalLink, Layers, ListChecks } from "lucide-react";
import { notFound } from "next/navigation";

import { CourseDeleteAction } from "@/components/admin/course-delete-action";
import { CourseForm } from "@/components/admin/course-form";
import { CourseStatusActions } from "@/components/admin/course-status-actions";
import { StatCard } from "@/components/admin/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listCategoryOptions } from "@/lib/admin-categories";
import { getAdminCourseDetail } from "@/lib/admin-courses";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "Course — Admin",
};

interface AdminCourseDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

function statusBadgeVariant(status: string): "default" | "outline" | "secondary" {
  if (status === "PUBLISHED") return "default";
  if (status === "DRAFT") return "outline";
  return "secondary";
}

/**
 * Admin course detail (P6-03, spec §14.3): identity + stats, the curriculum
 * as stored, the edit form, publication controls (status is what controls
 * catalog visibility), and guarded deletion. Every mutation is re-authorized
 * in the server action; the (admin) layout plus this page's guard keep the
 * area ADMIN-only.
 */
export default async function AdminCourseDetailPage({ params }: AdminCourseDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.courses" });

  const [course, categories] = await Promise.all([getAdminCourseDetail(id), listCategoryOptions()]);
  if (!course) notFound();

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  const lessonCount = course.sections.reduce((sum, section) => sum + section.lessons.length, 0);

  const cards = [
    {
      label: t("statSections"),
      value: String(course.sections.length),
      Icon: Layers,
      testid: "admin-course-stat-sections",
      footnotes: [{ label: t("footLessons"), value: String(lessonCount) }],
    },
    {
      label: t("statEnrollments"),
      value: String(course.enrollmentCount),
      Icon: ClipboardList,
      testid: "admin-course-stat-enrollments",
      footnotes: [],
    },
    {
      label: t("statQuizzes"),
      value: String(course.quizCount),
      Icon: BookOpen,
      testid: "admin-course-stat-quizzes",
      footnotes: [{ label: t("footCertificates"), value: String(course.certificateCount) }],
    },
    {
      label: t("statRating"),
      value: course.ratingCount > 0 ? course.ratingAverage.toFixed(1) : "—",
      Icon: ListChecks,
      testid: "admin-course-stat-rating",
      footnotes: [{ label: t("footReviews"), value: String(course.ratingCount) }],
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <Link
        href="/admin/courses"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-course-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToCourses")}
      </Link>

      {/* Identity header */}
      <div className="flex flex-wrap items-start gap-4" data-testid="admin-course-header">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-course-name">
            {course.title}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">/{course.slug}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge
              variant={statusBadgeVariant(course.status)}
              data-testid="admin-course-detail-status"
            >
              {t(`statuses.${course.status}`)}
            </Badge>
            <Badge variant="outline" data-testid="admin-course-detail-category">
              {course.category.name}
            </Badge>
            <Badge variant="outline">{t(`levels.${course.level}`)}</Badge>
            <Badge variant="outline">{t(`languages.${course.language}`)}</Badge>
            <Badge variant="secondary" data-testid="admin-course-detail-pricing">
              {course.pricingModel === "FREE"
                ? t("pricing.FREE")
                : `${course.currency ?? "USD"} ${course.price?.toFixed(2) ?? "—"}`}
            </Badge>
          </div>
          <p className="text-muted-foreground mt-2 text-sm">
            {t("instructorLabel", { name: course.instructorName })} ·{" "}
            {t("createdLabel", { date: dateFormat.format(course.createdAt) })} ·{" "}
            {t("updatedLabel", { date: dateFormat.format(course.updatedAt) })}
          </p>
          {course.status === "PUBLISHED" ? (
            <Button asChild variant="outline" size="sm" className="mt-3">
              <Link
                href={`/courses/${course.slug}`}
                data-testid="admin-course-view-catalog"
                target="_blank"
              >
                <ExternalLink aria-hidden className="h-4 w-4" />
                {t("viewInCatalog")}
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Stats */}
      <ul
        className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        data-testid="admin-course-stats-grid"
      >
        {cards.map(({ label, value, Icon, testid, footnotes }) => (
          <li key={testid}>
            <StatCard
              label={label}
              value={value}
              Icon={Icon}
              footnotes={footnotes}
              testid={testid}
            />
          </li>
        ))}
      </ul>

      {/* Curriculum */}
      <section className="mt-8" aria-labelledby="admin-course-curriculum-heading">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium" id="admin-course-curriculum-heading">
              {t("curriculumHeading")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {course.sections.length === 0 ? (
              <p
                className="text-muted-foreground text-sm"
                data-testid="admin-course-curriculum-empty"
              >
                {t("curriculumEmpty")}
              </p>
            ) : (
              <ol className="grid gap-4" data-testid="admin-course-curriculum-list">
                {course.sections.map((section, index) => (
                  <li key={section.id} className="rounded-lg border p-4">
                    <p className="text-sm font-medium">
                      <span className="text-muted-foreground me-1">{index + 1}.</span>
                      {section.title}
                    </p>
                    {section.lessons.length === 0 ? (
                      <p className="text-muted-foreground mt-2 text-xs">
                        {t("curriculumNoLessons")}
                      </p>
                    ) : (
                      <ul className="mt-2 grid gap-1.5">
                        {section.lessons.map((lesson) => (
                          <li
                            key={lesson.id}
                            className="text-muted-foreground flex items-center gap-2 text-xs"
                          >
                            <Badge variant="outline" className="text-[0.7rem]">
                              {t(`lessonTypes.${lesson.type}`)}
                            </Badge>
                            <span className="truncate">{lesson.title}</span>
                            {lesson.isPreview ? (
                              <Badge variant="secondary" className="text-[0.7rem]">
                                {t("previewBadge")}
                              </Badge>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Management panels */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="admin-course-edit-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-course-edit-heading">
                {t("editHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CourseForm
                mode="edit"
                courseId={course.id}
                categories={categories}
                initial={{
                  title: course.title,
                  slug: course.slug,
                  shortDescription: course.shortDescription,
                  description: course.description,
                  objectives: course.objectives,
                  prerequisites: course.prerequisites,
                  categoryId: course.categoryId,
                  instructorName: course.instructorName,
                  instructorBio: course.instructorBio,
                  level: course.level,
                  estimatedMinutes: course.estimatedMinutes,
                  language: course.language,
                  pricingModel:
                    course.pricingModel === "SUBSCRIPTION" ? "FREE" : course.pricingModel,
                  price: course.price,
                }}
              />
            </CardContent>
          </Card>
        </section>

        <div className="grid content-start gap-4">
          <section aria-labelledby="admin-course-status-heading">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium" id="admin-course-status-heading">
                  {t("statusHeading")}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                <p className="text-muted-foreground text-sm">{t("statusHelp")}</p>
                <CourseStatusActions
                  courseId={course.id}
                  currentStatus={course.status as "DRAFT" | "PUBLISHED" | "ARCHIVED"}
                />
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="admin-course-danger-heading">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium" id="admin-course-danger-heading">
                  {t("dangerHeading")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CourseDeleteAction
                  courseId={course.id}
                  title={course.title}
                  enrollmentCount={course.enrollmentCount}
                />
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
