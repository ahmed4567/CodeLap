"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { saveNotificationPreferencesAction } from "@/actions/notifications";
import { Button } from "@/components/ui/button";

export interface NotificationPreferencesFormProps {
  initial: { emailEnabled: boolean; announcementsEnabled: boolean };
}

/**
 * Email-preference toggles (P6-05, APP_SPEC §13): in-app rows are always
 * kept — these only gate the optional email delivery. Saves go through the
 * server action (zod-validated; the data layer upserts the preference row).
 */
export function NotificationPreferencesForm({ initial }: NotificationPreferencesFormProps) {
  const t = useTranslations("Notifications");
  const router = useRouter();
  const [emailEnabled, setEmailEnabled] = useState(initial.emailEnabled);
  const [announcementsEnabled, setAnnouncementsEnabled] = useState(
    initial.announcementsEnabled,
  );
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const result = await saveNotificationPreferencesAction(emailEnabled, announcementsEnabled);
    setPending(false);
    if (result.ok) {
      setMessage(t("preferencesSaved"));
      router.refresh();
    } else {
      setMessage(t(`preferencesErrors.${result.error}`));
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" data-testid="notification-preferences">
      <h2 className="text-lg font-semibold">{t("preferencesHeading")}</h2>
      <p className="text-muted-foreground text-xs">{t("preferencesNote")}</p>

      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={emailEnabled}
          onChange={(event) => setEmailEnabled(event.target.checked)}
          className="h-4 w-4"
          data-testid="notification-pref-email"
        />
        {t("emailLabel")}
      </label>

      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={announcementsEnabled}
          onChange={(event) => setAnnouncementsEnabled(event.target.checked)}
          className="h-4 w-4"
          data-testid="notification-pref-announcements"
        />
        {t("announcementsLabel")}
      </label>

      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? t("savingPreferences") : t("savePreferences")}
      </Button>

      {message ? (
        <p
          role="status"
          className="text-muted-foreground text-sm"
          data-testid="notification-pref-saved"
        >
          {message}
        </p>
      ) : null}
    </form>
  );
}
