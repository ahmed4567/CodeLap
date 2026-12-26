"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookmarkPlus, BookmarkCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toggleWishlistAction } from "@/actions/learning";
import type { MyCourseCard } from "@/lib/learning";
import { Link } from "@/i18n/navigation";

export interface WishlistCourse {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  instructorName: string;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  estimatedMinutes: number;
  pricingModel: "FREE" | "PREMIUM" | "SUBSCRIPTION";
  price: string | null;
  currency: string | null;
}

export interface MyCoursesTabsProps {
  courses: MyCourseCard[];
  wishlist: WishlistCourse[];
  activeTab: string;
  locale: string;
}

const TAB_KEYS = ["all", "in-progress", "completed", "saved"] as const;

/** My Courses tab view (P3-05) — tab links are shareable URLs. */
export function MyCoursesTabs({ courses, wishlist, activeTab }: MyCoursesTabsProps) {
  const t = useTranslations("Student");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const inProgress = courses.filter((c) => c.status === "ACTIVE");
  const completed = courses.filter((c) => c.status === "COMPLETED");

  const counts: Record<(typeof TAB_KEYS)[number], number> = {
    all: courses.length,
    "in-progress": inProgress.length,
    completed: completed.length,
    saved: wishlist.length,
  };

  function handleToggleWishlist(courseId: string) {
    startTransition(async () => {
      await toggleWishlistAction(courseId);
      router.refresh();
    });
  }

  return (
    <div>
      {/* Tab links */}
      <nav
        aria-label={t("tabsLabel")}
        className="mb-6 flex flex-wrap gap-2 border-b pb-2"
        data-testid="my-courses-tabs"
      >
        {TAB_KEYS.map((key) => (
          <Link
            key={key}
            href={key === "all" ? "/dashboard/courses" : `/dashboard/courses?tab=${key}`}
            aria-current={activeTab === key ? "page" : undefined}
            className={
              activeTab === key
                ? "rounded-full bg-foreground px-4 py-1.5 text-sm font-medium text-background"
                : "text-muted-foreground rounded-full px-4 py-1.5 text-sm hover:underline"
            }
            data-testid={`tab-${key}`}
          >
            {t(`tabs.${key}`)} ({counts[key]})
          </Link>
        ))}
      </nav>

      {/* Course cards */}
      {activeTab === "saved" ? (
        wishlist.length === 0 ? (
          <EmptyHint textKey="wishlistEmpty" />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2" data-testid="wishlist-grid">
            {wishlist.map((course) => (
              <li key={course.id}>
                <Card size="sm">
                  <CardContent className="flex h-full flex-col gap-3">
                    <div>
                      <h3 className="font-semibold leading-snug">
                        <Link href={`/courses/${course.slug}`} className="hover:underline">
                          {course.title}
                        </Link>
                      </h3>
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
                        {course.shortDescription}
                      </p>
                    </div>
                    <div className="text-muted-foreground mt-auto flex items-center justify-between text-xs">
                      <span>{course.instructorName}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => handleToggleWishlist(course.id)}
                        aria-label={t("removeSaved")}
                        data-testid={`wishlist-toggle-${course.slug}`}
                      >
                        <BookmarkCheck aria-hidden className="h-4 w-4" />
                        {t("savedLabel")}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )
      ) : (() => {
        const list =
          activeTab === "in-progress" ? inProgress : activeTab === "completed" ? completed : courses;
        if (list.length === 0) return <EmptyHint textKey="noCourses" />;
        return (
          <ul className="grid gap-4 sm:grid-cols-2" data-testid="enrolled-grid">
            {list.map((course) => (
              <li key={course.courseId}>
                <Card size="sm">
                  <CardContent className="flex h-full flex-col gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold leading-snug">
                          <Link href={`/courses/${course.slug}`} className="hover:underline">
                            {course.title}
                          </Link>
                        </h3>
                        {course.status === "COMPLETED" ? (
                          <Badge variant="secondary" data-testid="completed-badge">
                            {t("completedBadge")}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
                        {course.shortDescription}
                      </p>
                    </div>

                    <div
                      className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
                      role="progressbar"
                      aria-valuenow={course.progressPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={t("progressLabel")}
                    >
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${course.progressPercent}%` }}
                      />
                    </div>

                    <div className="text-muted-foreground mt-auto flex items-center justify-between text-xs">
                      <span>
                        {t("progressPercent", { percent: course.progressPercent })}
                      </span>
                      {course.nextLessonId ? (
                        <Button size="sm" asChild data-testid={`resume-${course.slug}`}>
                          <Link href={`/learn/${course.slug}/${course.nextLessonId}`}>
                            {t("resumeButton")}
                          </Link>
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        );
      })()}
    </div>
  );
}

function EmptyHint({ textKey }: { textKey: string }) {
  const t = useTranslations("Student");
  return (
    <Card size="sm">
      <CardContent className="text-muted-foreground py-6 text-center text-sm">
        {t(textKey)}
      </CardContent>
    </Card>
  );
}

/** Small helper re-exported for the catalog save button (P3-05 wishlist). */
export function SaveCourseButton({
  courseId,
  initiallySaved,
  signedIn,
}: {
  courseId: string;
  initiallySaved: boolean;
  signedIn: boolean;
}) {
  const t = useTranslations("Student");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(initiallySaved);

  if (!signedIn) {
    return (
      <Button size="sm" variant="outline" asChild data-testid="save-login-required">
        <Link href="/login">
          <BookmarkPlus aria-hidden className="h-4 w-4" />
          {t("saveCourse")}
        </Link>
      </Button>
    );
  }

  function handleToggle() {
    startTransition(async () => {
      const result = await toggleWishlistAction(courseId);
      if (result.ok) {
        setSaved((prev) => !prev);
        router.refresh();
      }
    });
  }

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={handleToggle}
      data-testid="save-course-button"
    >
      <BookmarkCheck aria-hidden className="h-4 w-4" />
      {saved ? t("savedLabel") : t("saveCourse")}
    </Button>
  );
}
