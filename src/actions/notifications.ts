"use server";

import {
  markAllNotificationsRead,
  markNotificationRead,
  setNotificationPreferences,
} from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/guards";
import { notificationPreferencesSchema } from "@/lib/validations/notifications";

/**
 * Student notification actions (P6-05, APP_SPEC §13): read-marking and the
 * preference toggles. Ownership is enforced in the data layer — the update
 * matches on (id, userId), so one user can never mark another's rows.
 */

export type NotificationActionError =
  "unauthenticated" | "not_found" | "invalid_input" | "rate_limited";

export type MarkReadResult = { ok: true } | { ok: false; error: NotificationActionError };

export async function markNotificationReadAction(id: unknown): Promise<MarkReadResult> {
  if (typeof id !== "string" || id.length === 0) {
    return { ok: false, error: "not_found" };
  }

  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const changed = await markNotificationRead(user.id, id);
  return changed ? { ok: true } : { ok: false, error: "not_found" };
}

export async function markAllNotificationsReadAction(): Promise<MarkReadResult> {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }
  await markAllNotificationsRead(user.id);
  return { ok: true };
}

export async function saveNotificationPreferencesAction(
  emailEnabled: unknown,
  announcementsEnabled: unknown,
): Promise<MarkReadResult> {
  const user = await getSessionUser();
  if (!user || user.status !== "ACTIVE") {
    return { ok: false, error: "unauthenticated" };
  }

  const limit = await checkRateLimit("notificationPrefs", `user:${user.id}`);
  if (!limit.success) return { ok: false, error: "rate_limited" };

  const parsed = notificationPreferencesSchema.safeParse({ emailEnabled, announcementsEnabled });
  if (!parsed.success) return { ok: false, error: "invalid_input" };

  await setNotificationPreferences(user.id, parsed.data);
  return { ok: true };
}
