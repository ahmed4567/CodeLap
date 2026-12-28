import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronLeft, ChevronRight } from "lucide-react";

import {
  MarkAllReadButton,
  MarkReadButton,
} from "@/components/notifications/notification-actions";
import { NotificationPreferencesForm } from "@/components/notifications/notification-preferences-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireAuthOrRedirect } from "@/lib/guards";
import { notificationCopy } from "@/lib/notification-copy";
import {
  getNotificationPreferences,
  listUserNotifications,
} from "@/lib/notifications";
import {
  NOTIFICATIONS_PAGE_SIZE,
  parseNotificationsQuery,
} from "@/lib/validations/notifications";

export const metadata: Metadata = {
  title: "Notifications — CodeLap",
};

interface NotificationsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * The recipient's notification inbox (P6-05, APP_SPEC §13). Every query is
 * scoped to the signed-in user's own rows; guests are redirected to sign
 * in. Titles/bodies are rendered in the *viewer's* locale at read time from
 * the type + locale-neutral params (lib/notification-copy.ts), so one
 * stored row serves English and Arabic users alike.
 */
export default async function NotificationsPage({
  params,
  searchParams,
}: NotificationsPageProps) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireAuthOrRedirect();
  const t = await getTranslations({ locale, namespace: "Notifications" });

  const query = parseNotificationsQuery(await searchParams);
  const [listing, preferences] = await Promise.all([
    listUserNotifications(user.id, query.page, NOTIFICATIONS_PAGE_SIZE),
    getNotificationPreferences(user.id),
  ]);
  // Out-of-range pages (e.g. stale links) clamp to the last real page.
  const page = Math.min(query.page, listing.pageCount);

  const dateFormat = new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl" data-testid="notifications-title">
          {t("title")}
        </h1>
        {listing.unread > 0 ? (
          <span
            className="bg-primary/10 text-primary rounded-full px-3 py-1 text-sm font-medium"
            data-testid="notifications-unread-count"
          >
            {t("unreadCount", { count: listing.unread })}
          </span>
        ) : null}
        {listing.unread > 0 ? (
          <div className="ms-auto">
            <MarkAllReadButton />
          </div>
        ) : null}
      </div>

      {listing.items.length === 0 ? (
        <p className="text-muted-foreground mt-10 text-center" data-testid="notifications-empty">
          {t("empty")}
        </p>
      ) : (
        <ul className="space-y-3" data-testid="notifications-list">
          {listing.items.map((item) => {
            const copy = notificationCopy(item.type, item.params, locale === "ar" ? "ar" : "en");
            const unreadItem = item.readAt === null;
            const content = (
              <>
                <span className={`block ${unreadItem ? "font-semibold" : "font-medium"}`}>
                  {copy.title}
                </span>
                {copy.body ? (
                  <span className="text-muted-foreground block text-sm">{copy.body}</span>
                ) : null}
                <span className="text-muted-foreground/70 mt-1 block text-xs">
                  {dateFormat.format(item.createdAt)}
                </span>
              </>
            );
            return (
              <li key={item.id} data-testid="notification-item">
                <Card
                  className={unreadItem ? "border-primary/40 bg-primary/5" : undefined}
                  data-unread={unreadItem ? "true" : undefined}
                >
                  <CardContent className="flex items-start justify-between gap-3 py-4">
                    {copy.href ? (
                      <Link href={copy.href} className="block min-w-0 flex-1 hover:underline">
                        {content}
                      </Link>
                    ) : (
                      <div className="min-w-0 flex-1">{content}</div>
                    )}
                    {unreadItem ? <MarkReadButton notificationId={item.id} /> : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {listing.pageCount > 1 ? (
        <nav
          aria-label={t("paginationLabel")}
          className="mt-8 flex items-center justify-center gap-2"
          data-testid="notifications-pagination"
        >
          {page > 1 ? (
            <Button variant="outline" size="sm" asChild>
              <Link
                href={page > 2 ? `/notifications?page=${page - 1}` : "/notifications"}
                rel="prev"
              >
                <ChevronLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
                {t("previous")}
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled aria-disabled="true">
              <ChevronLeft aria-hidden className="h-4 w-4 rtl:rotate-180" />
              {t("previous")}
            </Button>
          )}
          <span className="text-muted-foreground text-sm" aria-live="polite">
            {t("pageIndicator", { page, pageCount: listing.pageCount })}
          </span>
          {page < listing.pageCount ? (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/notifications?page=${page + 1}`} rel="next">
                {t("next")}
                <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled aria-disabled="true">
              {t("next")}
              <ChevronRight aria-hidden className="h-4 w-4 rtl:rotate-180" />
            </Button>
          )}
        </nav>
      ) : null}

      <div className="bg-card mt-10 rounded-lg border p-6">
        <NotificationPreferencesForm initial={preferences} />
      </div>
    </main>
  );
}
