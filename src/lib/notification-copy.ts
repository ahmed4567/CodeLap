/**
 * Locale-neutral notification copy (P6-05, APP_SPEC §13). Notifications store
 * a type + params JSON and are rendered in the *viewer's* locale at read
 * time, so the same row serves English and Arabic users. This module is the
 * single source of that bilingual copy — used by the student notifications
 * page (server-rendered) and the optional email sender.
 *
 * Subscription/payment notification events (§13) are deferred with decision
 * D-01 (offline collection); they get copy here when they return post-MVP.
 */

export const NOTIFICATION_TYPES = [
  "ENROLLMENT_CONFIRMED",
  "COURSE_COMPLETED",
  "CERTIFICATE_ISSUED",
  "NEW_COURSE_PUBLISHED",
  "PLATFORM_ANNOUNCEMENT",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export function isNotificationType(value: unknown): value is NotificationType {
  return (
    typeof value === "string" &&
    (NOTIFICATION_TYPES as readonly string[]).includes(value)
  );
}

export interface NotificationCopy {
  title: string;
  body: string | null;
  /** Bare (locale-unprefixed) app path for the CTA link, if any. */
  href: string | null;
}

type Params = Record<string, unknown>;

function param(params: Params, key: string): string | null {
  const value = params[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function courseTitle(params: Params): string {
  return param(params, "courseTitle") ?? "";
}

function courseSlug(params: Params): string | null {
  return param(params, "courseSlug");
}

export function notificationCopy(
  type: NotificationType,
  rawParams: unknown,
  locale: "en" | "ar",
): NotificationCopy {
  const params: Params =
    typeof rawParams === "object" && rawParams !== null ? (rawParams as Params) : {};

  switch (type) {
    case "ENROLLMENT_CONFIRMED": {
      const title = param(params, "courseTitle");
      return locale === "ar"
        ? {
            title: title ? `تم تأكيد تسجيلك في «${title}»` : "تم تأكيد التسجيل",
            body: "أصبح لديك الآن حق الوصول الكامل إلى الدورة.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          }
        : {
            title: title ? `Enrollment confirmed: ${title}` : "Enrollment confirmed",
            body: "You now have full access to the course.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          };
    }

    case "COURSE_COMPLETED": {
      const title = courseTitle(params);
      return locale === "ar"
        ? {
            title: title ? `أكملت «${title}»` : "أكملت دورة",
            body: "أحسنت — أنهيت جميع متطلبات الدورة.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          }
        : {
            title: title ? `You completed ${title}` : "You completed a course",
            body: "Well done — you finished every course requirement.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          };
    }

    case "CERTIFICATE_ISSUED": {
      const verificationId = param(params, "certificateVerificationId");
      const title = courseTitle(params);
      return locale === "ar"
        ? {
            title: title ? `شهادتك في «${title}» جاهزة` : "شهادتك جاهزة",
            body: "يمكنك تنزيلها والتحقق منها في أي وقت.",
            href: verificationId ? `/verify/${verificationId}` : null,
          }
        : {
            title: title ? `Your certificate for ${title} is ready` : "Your certificate is ready",
            body: "You can download it and verify it any time.",
            href: verificationId ? `/verify/${verificationId}` : null,
          };
    }

    case "NEW_COURSE_PUBLISHED": {
      const title = courseTitle(params);
      return locale === "ar"
        ? {
            title: title ? `دورة جديدة: «${title}»` : "دورة جديدة",
            body: "أُضيفت إلى الفهرس وهي متاحة الآن.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          }
        : {
            title: title ? `New course: ${title}` : "New course",
            body: "It just landed in the catalog and is available now.",
            href: courseSlug(params) ? `/courses/${courseSlug(params)}` : null,
          };
    }

    case "PLATFORM_ANNOUNCEMENT": {
      // Admin-composed text is shown verbatim in every locale.
      return {
        title: param(params, "title") ?? "",
        body: param(params, "body"),
        href: null,
      };
    }
  }
}

/** Params shape persisted for course-scoped events. */
export interface CourseNotificationParams {
  courseTitle: string;
  courseSlug: string;
}

export interface CertificateNotificationParams extends CourseNotificationParams {
  certificateVerificationId: string;
}

export interface AnnouncementNotificationParams {
  title: string;
  body: string;
}
