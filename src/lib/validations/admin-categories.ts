import { z } from "zod";

/**
 * Validation layer for admin category management (P6-03, APP_SPEC §14.4):
 * create, edit, delete, and featured ordering. Slugs must stay kebab-case
 * because the public catalog filters by them; names and descriptions are
 * plain text validated server-side.
 */

export const ADMIN_CATEGORY_SORTS = ["newest", "oldest", "name"] as const;
export type AdminCategorySort = (typeof ADMIN_CATEGORY_SORTS)[number];

export const ADMIN_CATEGORIES_PAGE_SIZE = 20;

export const adminCategoriesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  sort: z.enum(ADMIN_CATEGORY_SORTS).default("name"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export type AdminCategoriesQuery = z.infer<typeof adminCategoriesQuerySchema>;

/** Parses raw searchParams into a validated categories query (graceful drops). */
export function parseAdminCategoriesQuery(input: Record<string, unknown>): AdminCategoriesQuery {
  const shape = adminCategoriesQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminCategoriesQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return adminCategoriesQuerySchema.parse(raw);
}

/** Query-string built from a categories query, keeping only set filters. */
export function adminCategoriesQueryToParams(query: AdminCategoriesQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.sort !== "name") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

// ---------------------------------------------------------------------------
// Category input (create + edit share the same shape)
// ---------------------------------------------------------------------------

/** Kebab-case slugs used by the catalog filters and category links. */
export const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(80, "Slug must be at most 80 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase kebab-case (letters, digits, hyphens)",
  );

/** Empty string, null, and undefined all mean "not provided". */
function optionalText(max: number) {
  return z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? null : String(value).trim(),
    z.string().max(max).nullable(),
  );
}

const categoryOrderIndex = z.coerce
  .number()
  .int("Order must be a whole number")
  .min(0, "Order starts at 0")
  .max(999, "Order must be at most 999");

/** Body accepted by the create-category action. */
export const adminCategoryCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name must be at most 80 characters"),
  slug: categorySlugSchema,
  description: optionalText(300),
  isFeatured: z.coerce.boolean().default(false),
  orderIndex: categoryOrderIndex.default(0),
});

export type AdminCategoryCreateInput = z.infer<typeof adminCategoryCreateSchema>;

/** Body accepted by the update-category action (slug edits allowed; unique). */
export const adminCategoryUpdateSchema = adminCategoryCreateSchema;

export type AdminCategoryUpdateInput = z.infer<typeof adminCategoryUpdateSchema>;
