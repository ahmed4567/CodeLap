import { describe, expect, it } from "vitest";

import { NOTIFICATION_TYPES, isNotificationType, notificationCopy } from "@/lib/notification-copy";

describe("isNotificationType", () => {
  it("accepts every MVP event and rejects the rest", () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(isNotificationType(type)).toBe(true);
    }
    expect(isNotificationType("PAYMENT_RECEIPT")).toBe(false); // deferred with D-01
    expect(isNotificationType("")).toBe(false);
    expect(isNotificationType(null)).toBe(false);
  });
});

describe("notificationCopy", () => {
  const courseParams = {
    courseTitle: "Modern Web Development",
    courseSlug: "modern-web-development",
  };
  const certParams = {
    ...courseParams,
    certificateVerificationId: "codelap-cert-x1",
  };

  it("renders enrollment confirmations with the course link in both locales", () => {
    const en = notificationCopy("ENROLLMENT_CONFIRMED", courseParams, "en");
    const ar = notificationCopy("ENROLLMENT_CONFIRMED", courseParams, "ar");
    expect(en.title).toContain("Modern Web Development");
    expect(en.href).toBe("/courses/modern-web-development");
    expect(ar.title).toContain("Modern Web Development");
    expect(ar.href).toBe("/courses/modern-web-development");
    expect(ar.title).not.toEqual(en.title);
  });

  it("renders completion and certificate events", () => {
    const completed = notificationCopy("COURSE_COMPLETED", courseParams, "en");
    const issued = notificationCopy("CERTIFICATE_ISSUED", certParams, "en");
    expect(completed.title).toContain("completed");
    expect(issued.href).toBe("/verify/codelap-cert-x1");
  });

  it("renders new-course announcements", () => {
    const en = notificationCopy("NEW_COURSE_PUBLISHED", courseParams, "en");
    expect(en.title).toContain("Modern Web Development");
    expect(en.href).toBe("/courses/modern-web-development");
  });

  it("shows the admin-composed announcement text verbatim in every locale", () => {
    const params = { title: "Ramadan study schedule", body: "New evening sessions start Monday." };
    for (const locale of ["en", "ar"] as const) {
      const copy = notificationCopy("PLATFORM_ANNOUNCEMENT", params, locale);
      expect(copy.title).toBe("Ramadan study schedule");
      expect(copy.body).toBe("New evening sessions start Monday.");
      expect(copy.href).toBeNull();
    }
  });

  it("degrades gracefully when params are missing or malformed", () => {
    const en = notificationCopy("ENROLLMENT_CONFIRMED", {}, "en");
    expect(en.title).toBe("Enrollment confirmed");
    expect(en.href).toBeNull();

    const bad = notificationCopy("ENROLLMENT_CONFIRMED", "not-an-object" as unknown, "en");
    expect(bad.title).toBe("Enrollment confirmed");

    const nullParams = notificationCopy("COURSE_COMPLETED", null, "ar");
    expect(nullParams.title).toContain("دورة");
  });

  it("covers every MVP type without throwing", () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(() => notificationCopy(type, {}, "en")).not.toThrow();
      expect(() => notificationCopy(type, {}, "ar")).not.toThrow();
    }
  });
});
