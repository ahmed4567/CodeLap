import type { Metadata } from "next";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  GraduationCap,
  TrendingUp,
  Users,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { RecentEnrollmentsList } from "@/components/admin/recent-enrollments";
import { StatCard } from "@/components/admin/stat-card";
import { TopCoursesList } from "@/components/admin/top-courses";
import { TrendChart } from "@/components/admin/trend-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAdminOverview,
  getEnrollmentTrend,
  getRecentEnrollments,
  getTopCourses,
} from "@/lib/admin-stats";
import { completionRate, dayPart } from "@/lib/admin-stats-math";
import { requireRoleOrRedirect } from "@/lib/guards";

export const metadata: Metadata = {
  title: "Admin — CodeLap",
};

/**
 * Admin overview (P6-01): platform stats straight from the database —
 * users, students, courses, enrollments, completions, certificates, quiz
 * attempts, and revenue. The layout already guards ADMIN server-side; the
 * page re-checks the role (defense in depth) before touching the data layer.
 */
export default async function AdminOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Admin" });
  const user = await requireRoleOrRedirect("ADMIN");

  const [stats, trend, topCourses, recentEnrollments] = await Promise.all([
    getAdminOverview(),
    getEnrollmentTrend(6),
    getTopCourses(4),
    getRecentEnrollments(5),
  ]);

  const rate = completionRate(stats.enrollments.completed, stats.enrollments.total);
  // Money follows the pricing page's display convention ("USD 9.99") — latin
  // digits and a currency code, safe inside RTL layouts.
  const money = (amount: number) => `USD ${amount.toFixed(2)}`;
  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const monthLabels = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    month: "short",
    timeZone: "UTC",
  });
  const labelFor = (key: string) => {
    const [year, month] = key.split("-");
    return monthLabels.format(new Date(Date.UTC(Number(year), Number(month) - 1, 1)));
  };

  const cards = [
    {
      label: t("statUsers"),
      value: String(stats.users.total),
      Icon: Users,
      testid: "admin-stat-users",
      footnotes: [
        { label: t("footActive"), value: String(stats.users.active) },
        { label: t("footSuspended"), value: String(stats.users.suspended) },
        { label: t("footAdmins"), value: String(stats.users.admins) },
      ],
    },
    {
      label: t("statStudents"),
      value: String(stats.users.activeStudents),
      Icon: GraduationCap,
      testid: "admin-stat-students",
      footnotes: [{ label: t("footNewThisMonth"), value: String(stats.users.newThisMonth) }],
    },
    {
      label: t("statCourses"),
      value: String(stats.courses.total),
      Icon: BookOpen,
      testid: "admin-stat-courses",
      footnotes: [
        { label: t("footPublished"), value: String(stats.courses.published) },
        { label: t("footDraft"), value: String(stats.courses.draft) },
        { label: t("footArchived"), value: String(stats.courses.archived) },
      ],
    },
    {
      label: t("statEnrollments"),
      value: String(stats.enrollments.total),
      Icon: ClipboardList,
      testid: "admin-stat-enrollments",
      footnotes: [
        { label: t("footInProgress"), value: String(stats.enrollments.inProgress) },
        { label: t("footCompleted"), value: String(stats.enrollments.completed) },
      ],
    },
    {
      label: t("statCompletions"),
      value: String(stats.enrollments.completed),
      Icon: CheckCircle2,
      testid: "admin-stat-completions",
      footnotes: [{ label: t("footRate"), value: rate === null ? "—" : `${rate}%` }],
    },
    {
      label: t("statCertificates"),
      value: String(stats.certificates.total),
      Icon: Award,
      testid: "admin-stat-certificates",
      footnotes: [{ label: t("footRevoked"), value: String(stats.certificates.revoked) }],
    },
    {
      label: t("statQuizAttempts"),
      value: String(stats.quizAttempts.total),
      Icon: ClipboardList,
      testid: "admin-stat-quiz-attempts",
      footnotes: [{ label: t("footPassed"), value: String(stats.quizAttempts.passed) }],
    },
    {
      label: t("statRevenue"),
      value: money(stats.revenue.totalUsd),
      Icon: DollarSign,
      testid: "admin-stat-revenue",
      footnotes: [
        { label: t("footPayments"), value: String(stats.revenue.paymentsCount) },
        { label: t("footThisMonth"), value: money(stats.revenue.thisMonthUsd) },
      ],
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-overview-title">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-overview-greeting">
          {t("greeting", {
            name: user.name ?? "",
            part: t(`dayPart.${dayPart(new Date().getUTCHours())}`),
          })}
        </p>
      </div>

      {/* Stats cards */}
      <ul
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
        data-testid="admin-stats-grid"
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

      {/* Offline payments exist — revenue is live. When none are recorded
          yet, the note says where they come from instead of implying $0 with
          no explanation (decision D-01: offline collection, admins record). */}
      {stats.revenue.hasTransactions ? null : (
        <p className="text-muted-foreground mt-3 text-xs" data-testid="admin-revenue-note">
          {t("revenueNote")}
        </p>
      )}

      {/* Enrollment trend */}
      <section aria-labelledby="trend-heading" className="mt-10">
        <h2 id="trend-heading" className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <TrendingUp aria-hidden className="text-primary size-5" />
          {t("trendHeading")}
        </h2>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">{t("trendSubtitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <TrendChart
              points={trend}
              labelFor={labelFor}
              ariaLabel={t("trendAriaLabel")}
              testid="admin-enrollment-trend"
            />
          </CardContent>
        </Card>
      </section>

      {/* Top courses + recent enrollments */}
      <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="top-courses-heading">
          <h2 id="top-courses-heading" className="mb-3 text-lg font-semibold">
            {t("topCoursesHeading")}
          </h2>
          <Card>
            <CardContent>
              <TopCoursesList
                courses={topCourses}
                emptyLabel={t("topCoursesEmpty")}
                countLabel={t("topCoursesCount")}
              />
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="recent-enrollments-heading">
          <h2 id="recent-enrollments-heading" className="mb-3 text-lg font-semibold">
            {t("recentEnrollmentsHeading")}
          </h2>
          <Card>
            <CardContent>
              <RecentEnrollmentsList
                enrollments={recentEnrollments}
                emptyLabel={t("recentEnrollmentsEmpty")}
                formatEnrolledAt={(date) => dateFormat.format(date)}
              />
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
