import { getTranslations } from "next-intl/server";
import { Bell } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { countUnreadNotifications } from "@/lib/notifications";

/**
 * Notification bell for the site header (P6-05): the unread count is read
 * server-side per request (the header renders per-request — the session is
 * read there), so the badge reflects the last page load.
 */
export async function NotificationBell({ userId }: { userId: string }) {
  const t = await getTranslations("Notifications");
  const unread = await countUnreadNotifications(userId);

  return (
    <Link
      href="/notifications"
      aria-label={unread > 0 ? t("bellUnreadLabel", { count: unread }) : t("bellLabel")}
      className="text-muted-foreground hover:text-foreground hover:bg-muted relative inline-flex h-9 w-9 items-center justify-center rounded-md transition-colors"
      data-testid="notification-bell"
      data-unread={unread > 0 ? "true" : undefined}
    >
      <Bell aria-hidden className="h-5 w-5" />
      {unread > 0 ? (
        <span
          className="bg-primary text-primary-foreground absolute -top-0.5 -end-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums"
          data-testid="notification-bell-count"
        >
          {unread > 99 ? "99+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
