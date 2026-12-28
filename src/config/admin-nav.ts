/**
 * Admin area navigation (P6-01). Items are added as their pages land:
 * the overview ships with the layout; P6-02 (users), P6-06 (enrollments —
 * the offline-payment fulfillment path), P6-03 (courses and categories),
 * P6-05 (reviews moderation + announcements) and later sections extend
 * this list with their routes.
 */
export const adminNav = [
  { key: "overview", href: "/admin", exact: true },
  { key: "users", href: "/admin/users", exact: false },
  { key: "enrollments", href: "/admin/enrollments", exact: false },
  { key: "courses", href: "/admin/courses", exact: false },
  { key: "categories", href: "/admin/categories", exact: false },
  { key: "reviews", href: "/admin/reviews", exact: false },
  { key: "announcements", href: "/admin/announcements", exact: false },
] as const;
