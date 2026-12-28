import { z } from "zod";

import { COURSE_LEVELS } from "@/lib/validations/catalog";

/**
 * Validation layer for admin course management (P6-03, APP_SPEC §14.3):
 * listing filters and the create/edit course form. Slugs must stay
 * kebab-case because the public catalog routes resolve courses by them;
 * money is validated as a plain string server-side, never trusted from the
 * client.
 */

export const ADMIN_COURSE_SORTS = ["newest", "oldest", "title", "price"] as const;
export type AdminCourseSort = (typeof ADMIN_COURSE_SORTS)[number];

export const ADMIN_COURSE_STATUS_FILTERS = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type AdminCourseStatusFilter = (typeof ADMIN_COURSE_STATUS_FILTERS)[number];

/** Pricing filters for the list; SUBSCRIPTION courses exist only via seed. */
export const ADMIN_COURSE_PRICING_FILTERS = ["FREE", "PREMIUM"] as const;
export type AdminCoursePricingFilter = (typeof ADMIN_COURSE_PRICING_FILTERS)[number];

export const ADMIN_COURSES_PAGE_SIZE = 10;

/** Pricing models an admin may set on the form (D-01: offline collection). */
export const ADMIN_COURSE_PRICING_MODELS = ["FREE", "PREMIUM"] as const;
export type AdminCoursePricingModel = (typeof ADMIN_COURSE_PRICING_MODELS)[number];

export const ADMIN_COURSE_LANGUAGES = ["en", "ar"] as const;
export type AdminCourseLanguage = (typeof ADMIN_COURSE_LANGUAGES)[number];

export const adminCoursesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  status: z.enum(ADMIN_COURSE_STATUS_FILTERS).optional(),
  pricing: z.enum(ADMIN_COURSE_PRICING_FILTERS).optional(),
  sort: z.enum(ADMIN_COURSE_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export type AdminCoursesQuery = z.infer<typeof adminCoursesQuerySchema>;

/**
 * Parses raw searchParams into a validated courses query. Invalid values are
 * dropped individually (the established graceful-degradation pattern) so one
 * bad parameter never wipes out the other filters.
 */
export function parseAdminCoursesQuery(input: Record<string, unknown>): AdminCoursesQuery {
  const shape = adminCoursesQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminCoursesQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return adminCoursesQuerySchema.parse(raw);
}

/** Query-string built from a courses query, keeping only set filters. */
export function adminCoursesQueryToParams(query: AdminCoursesQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.status) params.set("status", query.status);
  if (query.pricing) params.set("pricing", query.pricing);
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

// ---------------------------------------------------------------------------
// Course form input (create + edit share the same shape)
// ---------------------------------------------------------------------------

/** Kebab-case slugs the public course routes resolve by. */
export const courseSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(120, "Slug must be at most 120 characters")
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

/**
 * Objectives/prerequisites arrive as one textarea value (one item per line) or
 * an already-split array: normalize to a trimmed, non-empty list.
 */
function lineList(maxItems: number, maxItemLength: number) {
  return z.preprocess((value) => {
    if (Array.isArray(value)) {
      return value.map((item) => String(item).trim()).filter((item) => item.length > 0);
    }
    if (typeof value !== "string") return [];
    return value
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }, z.array(z.string().min(1).max(maxItemLength)).max(maxItems, `At most ${maxItems} items`));
}

/** Money as sent by forms: plain string, 1–7 digits, optional 2 decimals. */
const coursePrice = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,2})?$/, "Price must be a number with at most 2 decimals")
  .transform((value) => Number(value))
  .refine((value) => value >= 0.01, "Price must be at least 0.01");

const nullablePrice = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? null : String(value).trim()),
  z.union([coursePrice, z.literal(null)]),
);

/**
 * Body accepted by the create/update-course actions. The cross-field rule is
 * enforced with `superRefine`: PREMIUM courses carry a validated price, FREE
 * courses must not (the column stays null so the catalog renders them as
 * free — the price is never trusted from the client).
 */
export const adminCourseCreateSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(160, "Title must be at most 160 characters"),
    slug: courseSlugSchema,
    shortDescription: z
      .string()
      .trim()
      .min(10, "Short description must be at least 10 characters")
      .max(200, "Short description must be at most 200 characters"),
    description: z
      .string()
      .trim()
      .min(20, "Description must be at least 20 characters")
      .max(5000, "Description must be at most 5000 characters"),
    objectives: lineList(12, 200),
    prerequisites: lineList(12, 200),
    categoryId: z.string().trim().min(1).max(64),
    instructorName: z
      .string()
      .trim()
      .min(2, "Instructor name must be at least 2 characters")
      .max(80, "Instructor name must be at most 80 characters"),
    instructorBio: optionalText(300),
    level: z.enum(COURSE_LEVELS),
    estimatedMinutes: z.coerce
      .number()
      .int("Estimated minutes must be a whole number")
      .min(1, "Estimated minutes must be at least 1")
      .max(10000, "Estimated minutes must be at most 10000"),
    language: z.enum(ADMIN_COURSE_LANGUAGES),
    pricingModel: z.enum(ADMIN_COURSE_PRICING_MODELS),
    price: nullablePrice,
  })
  .superRefine((course, ctx) => {
    if (course.pricingModel === "PREMIUM" && course.price === null) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Premium courses need a price",
      });
    }
    if (course.pricingModel === "FREE" && course.price !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Free courses cannot carry a price",
      });
    }
  });

export type AdminCourseCreateInput = z.infer<typeof adminCourseCreateSchema>;

/** Body accepted by the update-course action (slug edits allowed; unique). */
export const adminCourseUpdateSchema = adminCourseCreateSchema;

export type AdminCourseUpdateInput = z.infer<typeof adminCourseUpdateSchema>;
