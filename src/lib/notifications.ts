import "server-only";

import { db } from "@/lib/db";
import { sendNotificationEmail } from "@/lib/email";
import { logger } from "@/lib/logger";
import { notificationCopy, type NotificationType } from "@/lib/notification-copy";

/**
 * Notifications pipeline (P6-05, APP_SPEC §13). Events are persisted as
 * in-app rows (type + locale-neutral params) and rendered in the viewer's
 * locale at read time — see lib/notification-copy.ts. Email is optional: it
 * is attempted when SMTP is configured and the recipient's preferences allow
 * it, and it can never fail the triggering flow (the in-app row is the
 * record). Subscription/payment events are deferred with decision D-01.
 */

export type NotificationParams = Record<string, string>;

/** Best-effort email for one notification; never throws. */
async function deliverEmail(
  userId: string,
  type: NotificationType,
  params: NotificationParams,
): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      profile: { select: { preferredLocale: true } },
      notificationPreference: { select: { emailEnabled: true, announcementsEnabled: true } },
    },
  });
  if (!user?.email) return;

  const preference = user.notificationPreference;
  if (preference?.emailEnabled === false) return;
  if (
    (type === "PLATFORM_ANNOUNCEMENT" || type === "NEW_COURSE_PUBLISHED") &&
    preference?.announcementsEnabled === false
  ) {
    return;
  }

  const locale = user.profile?.preferredLocale === "ar" ? "ar" : "en";
  const copy = notificationCopy(type, params, locale);

  try {
    await sendNotificationEmail({
      to: user.email,
      locale,
      title: copy.title,
      body: copy.body,
      href: copy.href,
    });
  } catch (error) {
    logger.error("Failed to send notification email", { error: String(error), type });
  }
}

/** Creates one in-app notification, then tries the optional email. */
export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  params?: NotificationParams;
}): Promise<string> {
  const params = input.params ?? {};
  const notification = await db.notification.create({
    data: { userId: input.userId, type: input.type, params },
    select: { id: true },
  });

  await deliverEmail(input.userId, input.type, params);
  return notification.id;
}

/**
 * Creates the same notification for many recipients at once (announcements
 * and new-course broadcasts). Email is attempted per recipient with their own
 * preferences; one user's failure never blocks the others.
 */
export async function broadcastNotification(input: {
  userIds: readonly string[];
  type: NotificationType;
  params?: NotificationParams;
}): Promise<number> {
  if (input.userIds.length === 0) return 0;

  await db.notification.createMany({
    data: input.userIds.map((userId) => ({
      userId,
      type: input.type,
      params: input.params ?? {},
    })),
  });

  for (const userId of input.userIds) {
    await deliverEmail(userId, input.type, input.params ?? {});
  }
  return input.userIds.length;
}

/**
 * ACTIVE users who want announcement-type events (PLATFORM_ANNOUNCEMENT and
 * NEW_COURSE_PUBLISHED). A missing preference row counts as opt-in — the
 * schema default is `true`.
 */
export async function announcementRecipientIds(): Promise<string[]> {
  const users = await db.user.findMany({
    where: {
      status: "ACTIVE",
      OR: [
        { notificationPreference: { is: null } },
        { notificationPreference: { announcementsEnabled: true } },
      ],
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

export interface NotificationRow {
  id: string;
  type: NotificationType;
  params: NotificationParams;
  readAt: Date | null;
  createdAt: Date;
}

/** Reads one user's notifications, newest first, with pagination. */
export async function listUserNotifications(
  userId: string,
  page: number,
  pageSize: number,
): Promise<{ items: NotificationRow[]; total: number; pageCount: number; unread: number }> {
  const [items, total, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: { id: true, type: true, params: true, readAt: true, createdAt: true },
    }),
    db.notification.count({ where: { userId } }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return {
    items: items as NotificationRow[],
    total,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    unread,
  };
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  return db.notification.count({ where: { userId, readAt: null } });
}

/** Marks one notification read; only the owner's row can ever match. */
export async function markNotificationRead(
  userId: string,
  notificationId: string,
): Promise<boolean> {
  const result = await db.notification.updateMany({
    where: { id: notificationId, userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count > 0;
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  announcementsEnabled: boolean;
}

const PREFERENCE_DEFAULTS: NotificationPreferences = {
  emailEnabled: true,
  announcementsEnabled: true,
};

/** A user's preferences; defaults when the row has never been saved. */
export async function getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
  const preference = await db.notificationPreference.findUnique({
    where: { userId },
    select: { emailEnabled: true, announcementsEnabled: true },
  });
  return preference ?? PREFERENCE_DEFAULTS;
}

export async function setNotificationPreferences(
  userId: string,
  input: NotificationPreferences,
): Promise<void> {
  await db.notificationPreference.upsert({
    where: { userId },
    create: {
      userId,
      emailEnabled: input.emailEnabled,
      announcementsEnabled: input.announcementsEnabled,
    },
    update: { emailEnabled: input.emailEnabled, announcementsEnabled: input.announcementsEnabled },
  });
}

export interface AnnouncementRecapRow {
  title: string;
  body: string;
  sentAt: Date;
  recipientCount: number;
}

/**
 * Recent platform announcements for the admin recap list: the newest
 * distinct title/body pairs with their recipient counts (an announcement
 * is one row per recipient, so the count is the broadcast size).
 */
export async function listRecentAnnouncements(): Promise<AnnouncementRecapRow[]> {
  const rows = await db.notification.findMany({
    where: { type: "PLATFORM_ANNOUNCEMENT" },
    orderBy: { createdAt: "desc" },
    take: 400,
    select: { params: true, createdAt: true },
  });

  const recap: AnnouncementRecapRow[] = [];
  for (const row of rows) {
    const params = row.params as { title?: unknown; body?: unknown };
    const title = typeof params.title === "string" ? params.title : "";
    const body = typeof params.body === "string" ? params.body : "";
    const existing = recap.find((item) => item.title === title && item.body === body);
    if (existing) {
      existing.recipientCount += 1;
    } else if (recap.length < 5) {
      recap.push({ title, body, sentAt: row.createdAt, recipientCount: 1 });
    }
  }
  return recap;
}

/**
 * Fire-and-forget event emitters used by domain actions. The triggering
 * flow (enrollment, completion, publication) is the source of truth — a
 * notification failure is logged and must never break it.
 */
export async function safeCreateNotification(input: {
  userId: string;
  type: NotificationType;
  params?: NotificationParams;
}): Promise<void> {
  try {
    await createNotification(input);
  } catch (error) {
    logger.error("Failed to create notification", { error: String(error), type: input.type });
  }
}

export async function safeBroadcastNotification(input: {
  userIds: readonly string[];
  type: NotificationType;
  params?: NotificationParams;
}): Promise<void> {
  try {
    await broadcastNotification(input);
  } catch (error) {
    logger.error("Failed to broadcast notification", { error: String(error), type: input.type });
  }
}
