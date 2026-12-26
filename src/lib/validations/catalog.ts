import { z } from "zod";

/** Course levels as exposed in the catalog filter UI. */
export const COURSE_LEVELS = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type CourseLevelFilter = (typeof COURSE_LEVELS)[number];

/** Catalog sort orders (APP_SPEC §4.2). */
export const CATALOG_SORTS = ["popular", "rating", "newest", "recommended", "price-asc"] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];

/** Duration buckets in minutes: short < 180, medium 180–360, long > 360. */
export const DURATION_BUCKETS = ["short", "medium", "long"] as const;
export type DurationBucket = (typeof DURATION_BUCKETS)[number];

export const DURATION_BUCKET_MINUTES: Record<DurationBucket, { min: number; max: number }> = {
  short: { min: 0, max: 180 },
  medium: { min: 180, max: 360 },
  long: { min: 360, max: Number.MAX_SAFE_INTEGER },
};

/** Price filter: free = FREE pricing model, paid = PREMIUM or SUBSCRIPTION. */
export const PRICE_FILTERS = ["free", "paid"] as const;
export type PriceFilter = (typeof PRICE_FILTERS)[number];

export const CATALOG_PAGE_SIZE = 9;

/**
 * Normalized catalog query, shared by the page (searchParams) and the query
 * layer. Everything is optional; the defaults give the unfiltered catalog.
 */
export const catalogQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  level: z.enum(COURSE_LEVELS).optional(),
  duration: z.enum(DURATION_BUCKETS).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  price: z.enum(PRICE_FILTERS).optional(),
  language: z.enum(["en", "ar"]).optional(),
  sort: z.enum(CATALOG_SORTS).default("recommended"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export type CatalogQuery = z.infer<typeof catalogQuerySchema>;

/**
 * Parses raw searchParams (Record<string, string | string[] | undefined>)
 * into a validated catalog query. Invalid values are dropped individually so
 * one bad parameter (e.g. `rating=abc`) degrades gracefully instead of
 * wiping out the other valid filters; defaults fill the rest.
 */
export function parseCatalogQuery(input: Record<string, unknown>): CatalogQuery {
  const shape = catalogQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    // First value wins when a param is repeated.
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof CatalogQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return catalogQuerySchema.parse(raw);
}

/** Query-string built from a catalog query, keeping only set filters. */
export function catalogQueryToParams(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  if (query.level) params.set("level", query.level);
  if (query.duration) params.set("duration", query.duration);
  if (query.rating !== undefined) params.set("rating", String(query.rating));
  if (query.price) params.set("price", query.price);
  if (query.language) params.set("language", query.language);
  if (query.sort !== "recommended") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}
