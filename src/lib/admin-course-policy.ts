/**
 * Pure publication-policy rules for admin course management (P6-03, APP_SPEC
 * §14.3). The acceptance criterion "publication status controls catalog
 * visibility" is enforced by the catalog queries (`status: "PUBLISHED"`), and
 * these transitions define which status moves an admin may make — every one
 * of them is re-checked server-side in `src/actions/admin-courses.ts`.
 */

export const COURSE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type CourseStatusValue = (typeof COURSE_STATUSES)[number];

/**
 * Allowed publication transitions. Every status can reach the other two, but
 * never itself (a same-status write is a rejected no-op, not a silent
 * success). Unpublish → DRAFT takes the course out of the catalog
 * immediately; Archive keeps it out of the catalog while preserving the
 * record and its enrollments.
 */
export const COURSE_STATUS_TRANSITIONS: Record<CourseStatusValue, CourseStatusValue[]> = {
  DRAFT: ["PUBLISHED", "ARCHIVED"],
  PUBLISHED: ["DRAFT", "ARCHIVED"],
  ARCHIVED: ["DRAFT", "PUBLISHED"],
};

export function isCourseStatus(value: unknown): value is CourseStatusValue {
  return (
    typeof value === "string" && (COURSE_STATUSES as readonly string[]).includes(value)
  );
}

/** True when an admin may move a course from one status to another. */
export function canTransitionCourseStatus(
  from: CourseStatusValue,
  to: CourseStatusValue,
): boolean {
  if (from === to) return false;
  return COURSE_STATUS_TRANSITIONS[from].includes(to);
}

/**
 * The admin UI only renders buttons for the transitions this map allows, but
 * the server action re-validates with `canTransitionCourseStatus` — the UI is
 * never trusted.
 */
export function allowedStatusTargets(
  current: CourseStatusValue,
): CourseStatusValue[] {
  return COURSE_STATUS_TRANSITIONS[current];
}
