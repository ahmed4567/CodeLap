"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, CheckCheck } from "lucide-react";

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/actions/notifications";
import { Button } from "@/components/ui/button";

/**
 * Mark-read controls for the notifications page (P6-05). The server actions
 * scope every write to the signed-in user — ids belonging to another account
 * match zero rows.
 */
export function MarkReadButton({ notificationId }: { notificationId: string }) {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function markRead() {
    setPending(true);
    await markNotificationReadAction(notificationId);
    setPending(false);
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={markRead}
      disabled={pending}
      data-testid="notification-mark-read"
    >
      <Check aria-hidden className="h-4 w-4" />
      {t("markRead")}
    </Button>
  );
}

export function MarkAllReadButton() {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function markAllRead() {
    setPending(true);
    await markAllNotificationsReadAction();
    setPending(false);
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={markAllRead}
      disabled={pending}
      data-testid="notifications-mark-all-read"
    >
      <CheckCheck aria-hidden className="h-4 w-4" />
      {t("markAllRead")}
    </Button>
  );
}
