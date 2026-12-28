"use server";

import { headers } from "next/headers";

import { logger } from "@/lib/logger";
import { announcementRecipientIds, safeBroadcastNotification } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { isRole, roleAtLeast } from "@/lib/rbac";
import { announcementSchema } from "@/lib/validations/notifications";

/**
 * Admin announcements (P6-05, APP_SPEC §13 "important platform
 * announcements"): ADMIN-only, server-validated text, broadcast as in-app
 * notifications to every ACTIVE user who has announcements enabled (the
 * schema default is opt-in; a user's preference row can silence them).
 */

export type AdminAnnouncementError =
  "unauthenticated" | "forbidden" | "invalid_input" | "rate_limited";

export type AdminAnnouncementResult =
  { ok: true; recipientCount: number } | { ok: false; error: AdminAnnouncementError };

async function clientIdentifier(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? "local";
}

export async function adminSendAnnouncementAction(
  title: unknown,
  body: unknown,
): Promise<AdminAnnouncementResult> {
  const acting = await getSessionUser();
  if (!acting || acting.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  if (!isRole(acting.role) || !roleAtLeast(acting.role, "ADMIN")) {
    return { ok: false, error: "forbidden" };
  }

  const limit = await checkRateLimit(
    "adminAnnouncements",
    `user:${acting.id}:${await clientIdentifier()}`,
  );
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const parsed = announcementSchema.safeParse({ title, body });
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  const recipients = await announcementRecipientIds();
  await safeBroadcastNotification({
    userIds: recipients,
    type: "PLATFORM_ANNOUNCEMENT",
    params: { title: parsed.data.title, body: parsed.data.body },
  });

  logger.info("Admin sent announcement", {
    actingUserId: acting.id,
    recipientCount: recipients.length,
    title: parsed.data.title,
  });
  return { ok: true, recipientCount: recipients.length };
}
