import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ArrowLeft, Award, BookOpen, ClipboardList, Plus } from "lucide-react";
import { notFound } from "next/navigation";

import { StatCard } from "@/components/admin/stat-card";
import { UserEditForm } from "@/components/admin/user-edit-form";
import { UserStatusActions } from "@/components/admin/user-status-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { initials } from "@/lib/admin-stats-math";
import { getAdminUserDetail } from "@/lib/admin-users";
import { requireRoleOrRedirect } from "@/lib/guards";
import { Link } from "@/i18n/navigation";

export const metadata: Metadata = {
  title: "User — Admin — CodeLap",
};

interface AdminUserDetailPageProps {
  params: Promise<{ locale: string; id: string }>;
}

function roleBadgeVariant(role: string): "default" | "secondary" | "outline" {
  if (role === "ADMIN") return "default";
  if (role === "INSTRUCTOR") return "secondary";
  return "outline";
}

/**
 * Admin user detail (P6-02, spec §14.2): identity, activity stats, edit form
 * (name + role), and suspend/restore. Every mutation is re-authorized in the
 * server action; the (admin) layout plus this page's guard keep the area
 * ADMIN-only.
 */
export default async function AdminUserDetailPage({ params }: AdminUserDetailPageProps) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const viewer = await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.users" });

  const user = await getAdminUserDetail(id);
  if (!user) notFound();

  const isSelf = viewer.id === user.id;
  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  const cards = [
    {
      label: t("statEnrollments"),
      value: String(user.enrollmentsTotal),
      Icon: ClipboardList,
      testid: "admin-user-stat-enrollments",
      footnotes: [{ label: t("footCompleted"), value: String(user.enrollmentsCompleted) }],
    },
    {
      label: t("statCertificates"),
      value: String(user.certificates),
      Icon: Award,
      testid: "admin-user-stat-certificates",
      footnotes: [],
    },
    {
      label: t("statQuizAttempts"),
      value: String(user.quizAttempts),
      Icon: BookOpen,
      testid: "admin-user-stat-quiz-attempts",
      footnotes: [],
    },
  ];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <Link
        href="/admin/users"
        className="text-muted-foreground hover:text-foreground mb-6 inline-flex items-center gap-1 text-sm font-medium"
        data-testid="admin-user-back"
      >
        <ArrowLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
        {t("backToUsers")}
      </Link>

      {/* Identity header */}
      <div className="flex flex-wrap items-center gap-4" data-testid="admin-user-header">
        <span
          aria-hidden
          className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-full text-lg font-semibold"
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-user-name">
            {user.name}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm" data-testid="admin-user-email">
            {user.email}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant={roleBadgeVariant(user.role)} data-testid="admin-user-detail-role">
              {t(`roles.${user.role}`)}
            </Badge>
            {user.status === "ACTIVE" ? (
              <Badge variant="outline" data-testid="admin-user-detail-status">
                {t("statuses.ACTIVE")}
              </Badge>
            ) : (
              <Badge variant="destructive" data-testid="admin-user-detail-status">
                {t("statuses.SUSPENDED")}
              </Badge>
            )}
            {user.emailVerified ? (
              <Badge variant="outline">{t("verified")}</Badge>
            ) : (
              <Badge variant="ghost">{t("notVerified")}</Badge>
            )}
            {user.status === "ACTIVE" ? (
              <Button asChild variant="outline" size="sm" className="ms-1">
                <Link
                  href={`/admin/enrollments/new?userId=${user.id}`}
                  data-testid="admin-user-grant-course"
                >
                  <Plus aria-hidden className="h-4 w-4" />
                  {t("grantCourse")}
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
        <dl className="ms-auto grid gap-1 text-sm">
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{t("joined")}</dt>
            <dd className="font-medium" data-testid="admin-user-joined">
              {dateFormat.format(user.createdAt)}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">{t("preferredLocale")}</dt>
            <dd className="font-medium" data-testid="admin-user-locale">
              {user.preferredLocale === "ar" ? "العربية" : "English"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Activity stats */}
      <ul
        className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
        data-testid="admin-user-stats-grid"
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

      {/* Management panels */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="admin-user-edit-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-user-edit-heading">
                {t("editHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <UserEditForm
                userId={user.id}
                initialName={user.name}
                initialRole={user.role}
                isSelf={isSelf}
              />
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="admin-user-status-heading">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium" id="admin-user-status-heading">
                {t("statusHeading")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4 text-sm">{t("statusHelp")}</p>
              <UserStatusActions userId={user.id} currentStatus={user.status} isSelf={isSelf} />
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}
