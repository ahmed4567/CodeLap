import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookOpen, Clock3, CheckCircle2, Bookmark, StickyNote } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { getSessionUser } from "@/lib/guards";
import {
  getContinueLearning,
  getDashboardStats,
} from "@/lib/learning";
import { Link } from "@/i18n/navigation";
import { ContinueLearningList } from "@/components/student/continue-learning";

export const metadata: Metadata = {
  title: "Dashboard — CodeLap",
};

/** Student dashboard (P3-01): stats cards + continue learning. */
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Student" });

  const user = await getSessionUser();
  const [stats, continueLearning] = await Promise.all([
    getDashboardStats(user!.id),
    getContinueLearning(user!.id),
  ]);

  const cards = [
    {
      label: t("statEnrolled"),
      value: stats.enrolledCount,
      Icon: BookOpen,
      testid: "stat-enrolled",
    },
    {
      label: t("statInProgress"),
      value: stats.inProgressCount,
      Icon: Clock3,
      testid: "stat-in-progress",
    },
    {
      label: t("statCompleted"),
      value: stats.completedCount,
      Icon: CheckCircle2,
      testid: "stat-completed",
    },
    {
      label: t("statHours"),
      value: stats.learningHours,
      Icon: Clock3,
      testid: "stat-hours",
    },
    {
      label: t("statBookmarks"),
      value: stats.bookmarkCount,
      Icon: Bookmark,
      testid: "stat-bookmarks",
    },
    {
      label: t("statNotes"),
      value: stats.noteCount,
      Icon: StickyNote,
      testid: "stat-notes",
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="dashboard-welcome">
          {t("welcome", { name: user!.name ?? "" })}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("subtitle")}</p>
      </div>

      {/* Stats cards */}
      <ul
        className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
        data-testid="stats-cards"
      >
        {cards.map(({ label, value, Icon, testid }) => (
          <li key={testid}>
            <Card size="sm">
              <CardContent className="flex flex-col gap-1">
                <Icon aria-hidden className="text-muted-foreground h-4 w-4" />
                <span className="text-2xl font-bold" data-testid={testid}>
                  {value}
                </span>
                <span className="text-muted-foreground text-xs">{label}</span>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      {/* Continue learning */}
      <section aria-labelledby="continue-heading" className="mt-10">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="continue-heading" className="text-lg font-semibold">
            {t("continueHeading")}
          </h2>
          <Link
            href="/dashboard/courses"
            className="text-sm underline-offset-4 hover:underline"
          >
            {t("allCoursesLink")}
          </Link>
        </div>
        <ContinueLearningList items={continueLearning} locale={locale} />
      </section>
    </main>
  );
}
