import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { AnnouncementForm } from "@/components/admin/announcement-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireRoleOrRedirect } from "@/lib/guards";
import { listRecentAnnouncements } from "@/lib/notifications";

export const metadata: Metadata = {
  title: "Announcements — Admin — CodeLap",
};

interface AdminAnnouncementsPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * Admin announcements (P6-05, APP_SPEC §13): compose a title + body and
 * broadcast it as an in-app notification to every ACTIVE user with
 * announcements enabled; the recap shows the most recent broadcasts with
 * their recipient counts. The (admin) layout guards ADMIN on every request;
 * the page re-checks as defense in depth.
 */
export default async function AdminAnnouncementsPage({
  params,
}: AdminAnnouncementsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireRoleOrRedirect("ADMIN");
  const t = await getTranslations({ locale, namespace: "Admin.announcements" });

  const recap = await listRecentAnnouncements();

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="admin-announcements-title">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">{t("subtitle")}</p>
      </div>

      <Card className="mb-8">
        <CardContent className="pt-6">
          <AnnouncementForm />
        </CardContent>
      </Card>

      <section aria-labelledby="announcements-recap-heading">
        <h2
          id="announcements-recap-heading"
          className="mb-3 text-lg font-semibold"
          data-testid="admin-announcements-recap-title"
        >
          {t("recapHeading")}
        </h2>
        {recap.length === 0 ? (
          <p className="text-muted-foreground text-sm" data-testid="admin-announcements-empty">
            {t("recapEmpty")}
          </p>
        ) : (
          <ul className="space-y-3" data-testid="admin-announcements-recap">
            {recap.map((item, index) => (
              <li key={`${item.title}-${index}`}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{item.title}</CardTitle>
                    <p className="text-muted-foreground text-xs">
                      {dateFormat.format(item.sentAt)} ·{" "}
                      {t("recapRecipients", { count: item.recipientCount })}
                    </p>
                  </CardHeader>
                  <CardContent className="text-muted-foreground text-sm">
                    {item.body.length > 200 ? `${item.body.slice(0, 200)}…` : item.body}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
