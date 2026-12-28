import { describe, expect, it } from "vitest";

import {
  announcementSchema,
  notificationPreferencesSchema,
  parseNotificationsQuery,
} from "@/lib/validations/notifications";

describe("notificationPreferencesSchema", () => {
  it("accepts the two boolean toggles", () => {
    expect(
      notificationPreferencesSchema.parse({ emailEnabled: false, announcementsEnabled: true }),
    ).toEqual({ emailEnabled: false, announcementsEnabled: true });
  });

  it("rejects missing or non-boolean fields", () => {
    expect(notificationPreferencesSchema.safeParse({ emailEnabled: "yes" }).success).toBe(false);
    expect(notificationPreferencesSchema.safeParse({}).success).toBe(false);
  });
});

describe("announcementSchema", () => {
  it("accepts a real announcement and trims it", () => {
    expect(
      announcementSchema.parse({ title: "  Winter schedule ", body: " Classes resume Jan 5. " }),
    ).toEqual({ title: "Winter schedule", body: "Classes resume Jan 5." });
  });

  it("rejects too-short and too-long text", () => {
    expect(announcementSchema.safeParse({ title: "ab", body: "x" }).success).toBe(false);
    expect(announcementSchema.safeParse({ title: "t".repeat(161), body: "b" }).success).toBe(false);
    expect(announcementSchema.safeParse({ title: "t", body: "b".repeat(4001) }).success).toBe(
      false,
    );
  });
});

describe("parseNotificationsQuery", () => {
  it("defaults to page 1", () => {
    expect(parseNotificationsQuery({})).toEqual({ page: 1 });
    expect(parseNotificationsQuery({ page: "" })).toEqual({ page: 1 });
  });

  it("accepts a valid page and drops a bad one", () => {
    expect(parseNotificationsQuery({ page: "3" })).toEqual({ page: 3 });
    expect(parseNotificationsQuery({ page: "nope" })).toEqual({ page: 1 });
    expect(parseNotificationsQuery({ page: "0" })).toEqual({ page: 1 });
  });
});
