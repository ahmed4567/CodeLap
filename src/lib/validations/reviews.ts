import { z } from "zod";

import {
  REVIEW_COMMENT_MAX,
  REVIEW_COMMENT_MIN,
  REVIEW_MAX_RATING,
  REVIEW_MIN_RATING,
} from "@/lib/review-policy";

/**
 * Validation layer for reviews (P6-05, APP_SPEC §12): the student-facing
 * write input, and the admin moderation-queue query that round-trips through
 * the URL. Everything is validated server-side — rating bounds and comment
 * length are never trusted from the client.
 */

export const REVIEW_RATING_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export const reviewInputSchema = z.object({
  rating: z.coerce
    .number()
    .int("rating must be a whole number of stars")
    .min(REVIEW_MIN_RATING)
    .max(REVIEW_MAX_RATING),
  comment: z
    .string()
    .trim()
    .min(REVIEW_COMMENT_MIN, "comment cannot be empty")
    .max(REVIEW_COMMENT_MAX),
});
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const ADMIN_REVIEW_SORTS = ["newest", "oldest", "rating"] as const;
export type AdminReviewSort = (typeof ADMIN_REVIEW_SORTS)[number];

export const ADMIN_REVIEWS_PAGE_SIZE = 10;

export const adminReviewsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(REVIEW_RATING_STATUSES).optional(),
  sort: z.enum(ADMIN_REVIEW_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type AdminReviewsQuery = z.infer<typeof adminReviewsQuerySchema>;

/**
 * Parses raw searchParams into a validated reviews query. Mirrors the
 * users/catalog/enrollments parsers: invalid values are dropped individually
 * instead of rejecting the whole query.
 */
export function parseAdminReviewsQuery(input: Record<string, unknown>): AdminReviewsQuery {
  const shape = adminReviewsQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    // First value wins when a param is repeated.
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminReviewsQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return adminReviewsQuerySchema.parse(raw);
}

/** Query-string built from a reviews query, keeping only set filters. */
export function adminReviewsQueryToParams(query: AdminReviewsQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}
