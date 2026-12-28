"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Megaphone } from "lucide-react";

import { adminSendAnnouncementAction } from "@/actions/admin-announcements";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Announcement composer (P6-05, APP_SPEC §13): an ADMIN writes a title +
 * body; the server action validates the text and broadcasts an in-app
 * notification to every ACTIVE user with announcements enabled. The recap
 * list re-renders through router.refresh on success.
 */
export function AnnouncementForm() {
  const t = useTranslations("Admin.announcements");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<
    { ok: true; text: string } | { ok: false; text: string } | null
  >(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const result = await adminSendAnnouncementAction(title, body);
    setPending(false);
    if (result.ok) {
      setMessage({ ok: true, text: t("sent", { count: result.recipientCount }) });
      setTitle("");
      setBody("");
      router.refresh();
    } else {
      setMessage({ ok: false, text: t(`errors.${result.error}`) });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" data-testid="announcement-form">
      <div className="flex items-center gap-2">
        <Megaphone aria-hidden className="text-primary h-5 w-5" />
        <h2 className="text-lg font-semibold">{t("formTitle")}</h2>
      </div>
      <div>
        <label htmlFor="announcement-title" className="mb-1 block text-sm font-medium">
          {t("titleLabel")}
        </label>
        <Input
          id="announcement-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
          minLength={3}
          maxLength={160}
          className="bg-background"
        />
      </div>
      <div>
        <label htmlFor="announcement-body" className="mb-1 block text-sm font-medium">
          {t("bodyLabel")}
        </label>
        <textarea
          id="announcement-body"
          value={body}
          onChange={(event) => setBody(event.target.value)}
          required
          minLength={3}
          maxLength={4000}
          rows={4}
          placeholder={t("bodyPlaceholder")}
          className="bg-background placeholder:text-muted-foreground focus-visible:ring-ring border-input flex min-h-20 w-full rounded-md border px-3 py-2 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>
      <Button type="submit" disabled={pending} data-testid="announcement-send">
        {pending ? t("sending") : t("send")}
      </Button>
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "rounded-md bg-emerald-500/10 p-2 text-sm text-emerald-700 dark:text-emerald-400"
              : "bg-destructive/10 text-destructive rounded-md p-2 text-sm"
          }
          data-testid={message.ok ? "announcement-sent" : "announcement-error"}
        >
          {message.text}
        </p>
      ) : null}
    </form>
  );
}
