import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { unstable_cache } from "next/cache";
import { Star, Clock3, BookOpen, Globe, CheckCircle2, ListChecks } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CurriculumList } from "@/components/catalog/curriculum-list";
import { DeleteReviewButton } from "@/components/catalog/delete-review-button";
import { EnrollButton } from "@/components/catalog/enroll-button";
import { HelpfulVoteButton } from "@/components/catalog/helpful-vote-button";
import { ReviewForm } from "@/components/catalog/review-form";
import { StarRating } from "@/components/catalog/star-rating";
import { formatPrice } from "@/components/catalog/course-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getCourseBySlug, getEnrollment } from "@/lib/catalog";
import { courseJsonLd, siteUrl } from "@/lib/seo";
import { getSessionUser } from "@/lib/guards";
import { isCourseSaved } from "@/lib/learning";
import { getUserCourseReview, listPublishedReviews } from "@/lib/reviews";
import { SaveCourseButton } from "@/components/student/my-courses-tabs";

interface CoursePageProps {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const cachedGetCourseBySlug = unstable_cache(
  async (slug: string) => getCourseBySlug(slug),
  ["catalog-course-detail"],
  { revalidate: 60, tags: ["courses"] },
);

export async function generateMetadata({
  params,
}: Pick<CoursePageProps, "params">): Promise<Metadata> {
  const { locale, slug } = await params;
  const course = await cachedGetCourseBySlug(slug);
  if (!course) return { title: "Course not found", robots: { index: false } };
  const canonical = `/${locale}/courses/${slug}`;
  return {
    title: course.title,
    description: course.shortDescription,
    alternates: {
      canonical,
      languages: {
        en: `/en/courses/${slug}`,
        ar: `/ar/courses/${slug}`,
      },
    },
    openGraph: {
      type: "website",
      title: course.title,
      description: course.shortDescription,
      url: canonical,
      locale: locale === "ar" ? "ar_EG" : "en_US",
    },
    twitter: {
      card: "summary",
      title: course.title,
      description: course.shortDescription,
    },
  };
}

/**
 * Course details page (P2-04). Guests get the full outline but only
 * preview lessons are unlocked; enrolled students see everything. The
 * enrollment state itself is read per-request (never cached). The reviews
 * section (P6-05) shows APPROVED reviews; enrolled learners may write one —
 * it stays hidden until an admin approves it (decision D-05).
 */
export default async function CoursePage({ params, searchParams }: CoursePageProps) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "CourseDetails" });

  const course = await cachedGetCourseBySlug(slug);
  if (!course) notFound();

  const user = await getSessionUser();
  const [enrollment, saved, publishedReviews, ownReview] = await Promise.all([
    user ? getEnrollment(user.id, course.id) : Promise.resolve(null),
    user ? isCourseSaved(user.id, course.id) : Promise.resolve(false),
    listPublishedReviews(course.id, user?.id ?? null),
    user ? getUserCourseReview(user.id, course.id) : Promise.resolve(null),
  ]);
  const enrolled = Boolean(enrollment);

  const { enrollError } = await searchParams;
  const errorKey =
    typeof enrollError === "string" && enrollError === "rate_limited" ? "rate_limited" : null;

  const tReviews = await getTranslations({ locale, namespace: "Reviews" });

  const price = formatPrice(course.pricingModel, course.price, course.currency, {
    free: t("priceFree"),
    subscription: t("priceSubscription"),
  });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      {/* Structured data (P7-03): schema.org Course, priced per the
          server-side pricing model. */}
      <JsonLd
        data={courseJsonLd(
          {
            slug: course.slug,
            title: course.title,
            shortDescription: course.shortDescription,
            pricingModel: course.pricingModel,
            price: course.price,
            currency: course.currency,
            language: course.language,
          },
          siteUrl(),
          locale,
        )}
      />
      {/* Header */}
      <div className="mb-8">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{t(`level.${course.level}`)}</Badge>
          <Badge variant="outline">{course.category.name}</Badge>
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <Globe aria-hidden className="h-3.5 w-3.5" />
            {course.language.toUpperCase()}
          </span>
        </div>
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="course-title">
          {course.title}
        </h1>
        <p className="text-muted-foreground mt-2 max-w-3xl">{course.shortDescription}</p>
        <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="flex items-center gap-1">
            <Star aria-hidden className="h-4 w-4 fill-amber-400 text-amber-400" />
            {course.ratingAverage > 0
              ? t("ratingValue", { rating: course.ratingAverage.toFixed(1) })
              : t("ratingNone")}
            <span className="text-muted-foreground/70">({course.ratingCount})</span>
          </span>
          <span className="flex items-center gap-1">
            <Clock3 aria-hidden className="h-4 w-4" />
            {t("durationHours", { hours: Math.round(course.estimatedMinutes / 60) })}
          </span>
          <span className="flex items-center gap-1">
            <BookOpen aria-hidden className="h-4 w-4" />
            {t("lessonCount", { count: course.lessonCount })}
          </span>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-8">
          {/* Description */}
          <section aria-labelledby="about-heading">
            <h2 id="about-heading" className="mb-3 text-lg font-semibold">
              {t("aboutHeading")}
            </h2>
            <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-line">
              {course.description}
            </p>
          </section>

          {/* Objectives + prerequisites */}
          <section aria-labelledby="objectives-heading" className="grid gap-6 sm:grid-cols-2">
            <div>
              <h2
                id="objectives-heading"
                className="mb-3 flex items-center gap-2 text-lg font-semibold"
              >
                <CheckCircle2 aria-hidden className="h-5 w-5 text-emerald-600" />
                {t("objectivesHeading")}
              </h2>
              {course.objectives.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {course.objectives.map((objective) => (
                    <li key={objective} className="flex gap-2">
                      <CheckCircle2
                        aria-hidden
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                      />
                      {objective}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                <ListChecks aria-hidden className="text-muted-foreground h-5 w-5" />
                {t("prerequisitesHeading")}
              </h2>
              {course.prerequisites.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {course.prerequisites.map((prerequisite) => (
                    <li key={prerequisite} className="flex gap-2">
                      <ListChecks
                        aria-hidden
                        className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0"
                      />
                      {prerequisite}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">{t("prerequisitesNone")}</p>
              )}
            </div>
          </section>

          {/* Curriculum */}
          <section aria-labelledby="curriculum-heading">
            <h2 id="curriculum-heading" className="mb-3 text-lg font-semibold">
              {t("curriculumHeading")}
            </h2>
            {!enrolled && course.previewLessonCount > 0 ? (
              <p className="text-muted-foreground mb-3 text-sm" data-testid="preview-hint">
                {t("previewHint", { count: course.previewLessonCount })}
              </p>
            ) : null}
            <CurriculumList locale={locale} sections={course.sections} canAccessAll={enrolled} />
          </section>

          {/* Instructor */}
          <section aria-labelledby="instructor-heading">
            <h2 id="instructor-heading" className="mb-3 text-lg font-semibold">
              {t("instructorHeading")}
            </h2>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{course.instructorName}</CardTitle>
              </CardHeader>
              {course.instructorBio ? (
                <CardContent className="text-muted-foreground text-sm">
                  {course.instructorBio}
                </CardContent>
              ) : null}
            </Card>
          </section>

          {/* Reviews (P6-05, APP_SPEC §12): APPROVED reviews are public and
              feed the rating; enrolled learners may write one — it stays
              hidden until an admin approves it (decision D-05). */}
          <section aria-labelledby="reviews-heading" data-testid="course-reviews">
            <h2 id="reviews-heading" className="mb-3 text-lg font-semibold">
              {tReviews("heading", { count: course.ratingCount })}
            </h2>

            {publishedReviews.length === 0 ? (
              <p className="text-muted-foreground text-sm" data-testid="course-reviews-empty">
                {tReviews("empty")}
              </p>
            ) : (
              <ul className="space-y-4">
                {publishedReviews.map((review) => (
                  <li
                    key={review.id}
                    className="bg-card rounded-lg border p-4"
                    data-testid="course-review-item"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StarRating
                        rating={review.rating}
                        label={tReviews("starsAria", { count: review.rating })}
                      />
                      <span className="text-sm font-medium">{review.authorName}</span>
                      <span className="text-muted-foreground text-xs">
                        {new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        }).format(review.createdAt)}
                      </span>
                    </div>
                    <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-line">
                      {review.comment}
                    </p>
                    <div className="mt-2">
                      {/* The author never sees a helpful button on their own
                          review (server policy + UI). */}
                      {user && review.authorId !== user.id ? (
                        <HelpfulVoteButton
                          reviewId={review.id}
                          helpfulCount={review.helpfulCount}
                          viewerVoted={review.viewerVoted}
                        />
                      ) : review.helpfulCount > 0 ? (
                        <span className="text-muted-foreground text-xs">{review.helpfulCount}</span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* The author's own review: edit form (re-moderated) or the
                create form; one review per learner per course. */}
            {enrolled ? (
              <div
                className="bg-muted/40 mt-4 rounded-lg border p-4"
                data-testid="own-review-state"
              >
                {ownReview ? (
                  <>
                    <div className="mb-1 flex flex-wrap items-center gap-3">
                      <StarRating
                        rating={ownReview.rating}
                        label={tReviews("starsAria", { count: ownReview.rating })}
                      />
                      <Badge
                        variant={
                          ownReview.status === "APPROVED"
                            ? "default"
                            : ownReview.status === "REJECTED"
                              ? "destructive"
                              : "outline"
                        }
                      >
                        {tReviews(`ownStatus.${ownReview.status}`)}
                      </Badge>
                      <DeleteReviewButton courseId={course.id} />
                    </div>
                    <p className="text-muted-foreground mb-3 text-xs">{tReviews("ownNote")}</p>
                    <p className="mb-3 text-sm font-medium">{tReviews("editPrompt")}</p>
                    <ReviewForm
                      courseId={course.id}
                      initial={{ rating: ownReview.rating, comment: ownReview.comment }}
                    />
                  </>
                ) : (
                  <>
                    <p className="mb-3 text-sm font-medium">{tReviews("writePrompt")}</p>
                    <ReviewForm courseId={course.id} />
                  </>
                )}
              </div>
            ) : null}
          </section>
        </div>

        {/* Enrollment sidebar */}
        <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start" data-testid="enroll-panel">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg" data-testid="course-price">
                {price}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <EnrollButton
                courseId={course.id}
                courseSlug={course.slug}
                pricingModel={course.pricingModel}
                enrolled={enrolled}
                signedIn={Boolean(user)}
              />
              {!enrolled ? (
                <SaveCourseButton
                  courseId={course.id}
                  initiallySaved={saved}
                  signedIn={Boolean(user)}
                />
              ) : null}
              {enrollment ? (
                <p className="text-muted-foreground text-xs" data-testid="enrollment-state">
                  {t(`enrollmentStatus.${enrollment.status}`)}
                </p>
              ) : null}
              {errorKey ? (
                <p
                  role="alert"
                  className="bg-destructive/10 text-destructive rounded-md p-2 text-xs"
                  data-testid="enroll-error"
                >
                  {t("enrollErrorRateLimited")}
                </p>
              ) : null}
              <p className="text-muted-foreground text-xs">{t("enrollNote")}</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </main>
  );
}
