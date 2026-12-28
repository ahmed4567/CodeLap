import { z } from "zod";

/**
 * Validation layer for admin enrollment + offline payment management (P6-06,
 * APP_SPEC §14.2/§11). Payments are collected offline (owner decision D-01,
 * 2026-12-28) and recorded by admins here — no gateway, no client-side
 * pricing trust: amounts, methods, and dates are validated server-side.
 */

export const ADMIN_ENROLLMENT_SORTS = ["newest", "oldest", "course"] as const;
export type AdminEnrollmentSort = (typeof ADMIN_ENROLLMENT_SORTS)[number];

export const ADMIN_ENROLLMENT_STATUS_FILTERS = ["ACTIVE", "COMPLETED"] as const;
export type AdminEnrollmentStatusFilter = (typeof ADMIN_ENROLLMENT_STATUS_FILTERS)[number];

/** Payment filter: paid, refunded, or no payment recorded at all. */
export const ADMIN_ENROLLMENT_PAYMENT_FILTERS = ["PAID", "REFUNDED", "NONE"] as const;
export type AdminEnrollmentPaymentFilter = (typeof ADMIN_ENROLLMENT_PAYMENT_FILTERS)[number];

export const ADMIN_ENROLLMENTS_PAGE_SIZE = 10;

export const adminEnrollmentsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(ADMIN_ENROLLMENT_STATUS_FILTERS).optional(),
  payment: z.enum(ADMIN_ENROLLMENT_PAYMENT_FILTERS).optional(),
  sort: z.enum(ADMIN_ENROLLMENT_SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

export type AdminEnrollmentsQuery = z.infer<typeof adminEnrollmentsQuerySchema>;

/**
 * Parses raw searchParams into a validated enrollments query. Mirrors the
 * users/catalog parsers: invalid values are dropped individually instead of
 * rejecting the whole query.
 */
export function parseAdminEnrollmentsQuery(input: Record<string, unknown>): AdminEnrollmentsQuery {
  const shape = adminEnrollmentsQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    // First value wins when a param is repeated.
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminEnrollmentsQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  return adminEnrollmentsQuerySchema.parse(raw);
}

/** Query-string built from an enrollments query, keeping only set filters. */
export function adminEnrollmentsQueryToParams(query: AdminEnrollmentsQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.status) params.set("status", query.status);
  if (query.payment) params.set("payment", query.payment);
  if (query.sort !== "newest") params.set("sort", query.sort);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

// ---------------------------------------------------------------------------
// Offline payment input (create + edit share the same shape)
// ---------------------------------------------------------------------------

export const PAYMENT_METHODS = ["BANK_TRANSFER", "CASH", "CARD", "OTHER"] as const;
export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];

/** Money as sent by forms: plain string, 1–7 digits, optional 2 decimals. */
const paymentAmount = z
  .string()
  .trim()
  .regex(/^\d{1,7}(\.\d{1,2})?$/, "Amount must be a number with at most 2 decimals")
  .transform((value) => Number(value))
  .refine((value) => value >= 0.01, "Amount must be at least 0.01");

/** ISO calendar date (YYYY-MM-DD) read as UTC midnight. */
const paymentDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the YYYY-MM-DD date format")
  .superRefine((value, ctx) => {
    // Real calendar check — JS dates silently roll impossible days over
    // (2026-02-31 → March 3), so the components are validated by hand.
    const parts = value.split("-").map(Number);
    const year = parts[0] ?? 0;
    const month = parts[1] ?? 0;
    const day = parts[2] ?? 0;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth) {
      ctx.addIssue({ code: "custom", message: "Date must be a real calendar day" });
    }
    if (year < 2000 || year > 2100) {
      ctx.addIssue({ code: "custom", message: "Date must be between 2000 and 2100" });
    }
  })
  .transform((value) => new Date(`${value}T00:00:00.000Z`))
  .refine((value) => !Number.isNaN(value.getTime()), "Date must be a real calendar day");

/** Empty string, null, and undefined all mean "not provided". */
function optionalText(max: number) {
  return z.preprocess(
    (value) => (value === "" || value === null || value === undefined ? null : String(value).trim()),
    z.string().max(max).nullable(),
  );
}

/** One offline payment as recorded by an admin (D-01: offline collection). */
export const paymentInputSchema = z.object({
  amount: paymentAmount,
  method: z.enum(PAYMENT_METHODS),
  reference: optionalText(64),
  note: optionalText(500),
  paidAt: paymentDate,
});

export type AdminPaymentInput = z.infer<typeof paymentInputSchema>;

/** Body accepted by the admin create-enrollment action. */
export const adminEnrollmentCreateSchema = z.object({
  userId: z.string().trim().min(1).max(64),
  courseId: z.string().trim().min(1).max(64),
  /** Optional: record the offline payment collected for this course. */
  payment: paymentInputSchema.optional(),
});

export type AdminEnrollmentCreateInput = z.infer<typeof adminEnrollmentCreateSchema>;

/** Enrollment status values accepted by the status action. */
export const ADMIN_ENROLLMENT_STATUSES = ["ACTIVE", "COMPLETED"] as const;
export type AdminEnrollmentStatus = (typeof ADMIN_ENROLLMENT_STATUSES)[number];

export function isValidAdminEnrollmentStatus(value: unknown): value is AdminEnrollmentStatus {
  return (
    typeof value === "string" && (ADMIN_ENROLLMENT_STATUSES as readonly string[]).includes(value)
  );
}
