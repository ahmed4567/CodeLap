export const ROLES = ["STUDENT", "INSTRUCTOR", "ADMIN"] as const;

export type Role = (typeof ROLES)[number];

/**
 * Permissions are coarse-grained capabilities. Fine-grained resource checks
 * (e.g. "owns this enrollment") always happen at the data layer on top of
 * these, never instead of them.
 */
export const PERMISSIONS = [
  "catalog:read",
  "lesson:read",
  "progress:write",
  "quiz:attempt",
  "review:write",
  "profile:manage",
  "course:manage",
  "user:manage",
  "financials:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  STUDENT: [
    "catalog:read",
    "lesson:read",
    "progress:write",
    "quiz:attempt",
    "review:write",
    "profile:manage",
  ],
  // Reserved for the future instructor module; no capabilities yet beyond students.
  INSTRUCTOR: [
    "catalog:read",
    "lesson:read",
    "progress:write",
    "quiz:attempt",
    "review:write",
    "profile:manage",
  ],
  ADMIN: PERMISSIONS,
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Role hierarchy check used by admin interfaces; STUDENT < INSTRUCTOR < ADMIN.
 */
export function roleAtLeast(role: Role, minimum: Role): boolean {
  return ROLES.indexOf(role) >= ROLES.indexOf(minimum);
}
