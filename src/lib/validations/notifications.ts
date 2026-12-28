import { z } from "zod";

/**
 * Validation layer for notifications (P6-05, APP_SPEC §13): preference writes
 * and the admin announcement composer. Both are validated server-side; the
 * announcement text is stored verbatim and shown in every locale.
 */

export const ANNOUNCEMENT_TITLE_MIN = 3;
export const ANNOUNCEMENT_TITLE_MAX = 160;
export const ANNOUNCEMENT_BODY_MIN = 3;
export const ANNOUNCEMENT_BODY_MAX = 4000;

export const notificationPreferencesSchema = z.object({
  emailEnabled: z.boolean(),
  announcementsEnabled: z.boolean(),
});
export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;

export const announcementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(ANNOUNCEMENT_TITLE_MIN, "announcement title is too short")
    .max(ANNOUNCEMENT_TITLE_MAX),
  body: z
    .string()
    .trim()
    .min(ANNOUNCEMENT_BODY_MIN, "announcement body is too short")
    .max(ANNOUNCEMENT_BODY_MAX),
});
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const NOTIFICATIONS_PAGE_SIZE = 25;

export const notificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export function parseNotificationsQuery(input: Record<string, unknown>): NotificationsQuery {
  const single = Array.isArray(input.page) ? input.page[0] : input.page;
  if (single === undefined || single === "") return notificationsQuerySchema.parse({});
  const parsed = notificationsQuerySchema.shape.page.safeParse(single);
  return parsed.success ? { page: parsed.data } : notificationsQuerySchema.parse({});
}
