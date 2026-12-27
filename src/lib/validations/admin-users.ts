import { z } from "zod";

/**
 * Admin users list query (P6-02, APP_SPEC §14.2): search, role and status
 * filters, sort orders — all round-tripping through the URL like the catalog
 * (P2-03) so admin views are shareable and work without JavaScript.
 */
export const ADMIN_USER_SORTS = ["newest", "oldest", "name"] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

export const ADMIN_USER_ROLE_FILTERS = ["STUDENT", "INSTRUCTOR", "ADMIN"] as const;
export type AdminUserRoleFilter = (typeof ADMIN_USER_ROLE_FILTERS)[number];

export const ADMIN_USER_STATUS_FILTERS = ["ACTIVE", "SUSPENDED"] as const;
export type AdminUserStatusFilter = (typeof ADMIN_USER_STATUS_FILTERS)[number];

export const ADMIN_USERS_PAGE_SIZE = 10;

export const adminUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: z.enum(ADMIN_USER_ROLE_FILTERS).optional(),
  status: z.enum(ADMIN_USER_STATUS_FILTERS).optional(),
  sort: z.enum(ADMIN_USER_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

/**
 * Parses raw searchParams into a validated users query. Mirrors the catalog:
 * invalid values are dropped individually (graceful degradation) instead of
 * rejecting the whole query.
 */
export function parseAdminUsersQuery(input: Record<string, unknown>): AdminUsersQuery {
  const shape = adminUsersQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    // First value wins when a param is repeated.
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminUsersQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return adminUsersQuerySchema.parse(raw);
}

/** Query-string built from a users query, keeping only set filters. */
export function adminUsersQueryToParams(query: AdminUsersQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.role) params.set("role", query.role);
  if (query.status) params.set("status", query.status);
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** Body accepted by the admin user-edit action (name + role). */
export const adminUserUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name must be at most 80 characters"),
  role: z.enum(["STUDENT", "INSTRUCTOR", "ADMIN"]),
});

export type AdminUserUpdateInput = z.infer<typeof adminUserUpdateSchema>;

/** Status values accepted by the suspend/restore action. */
export const ADMIN_USER_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type AdminUserStatus = (typeof ADMIN_USER_STATUSES)[number];

export function isValidAdminUserStatus(value: unknown): value is AdminUserStatus {
  return (
    typeof value === "string" && (ADMIN_USER_STATUSES as readonly string[]).includes(value)
  );
}
