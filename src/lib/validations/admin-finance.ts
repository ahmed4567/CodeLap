import { z } from "zod";

import { PAYMENT_METHODS } from "@/lib/validations/admin-enrollments";

/**
 * Validation layer for the financial report export (P6-04, APP_SPEC §14.5 —
 * "export financial reports"). Payments are collected offline (decision
 * D-01, 2026-12-28) and recorded by admins through the enrollment area
 * (P6-06), so the exportable ledger is the Payment table. The route is
 * read-only: every value here only narrows the exported rows.
 */

export const PAYMENT_STATUS_FILTERS = ["PAID", "REFUNDED"] as const;
export type PaymentStatusFilter = (typeof PAYMENT_STATUS_FILTERS)[number];

/** ISO calendar day (YYYY-MM-DD) read as UTC midnight, kept as a Date. */
const exportDate = z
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

export const adminPaymentsExportQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(PAYMENT_STATUS_FILTERS).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  from: exportDate.optional(),
  to: exportDate.optional(),
});

export type AdminPaymentsExportQuery = z.infer<typeof adminPaymentsExportQuerySchema>;

/**
 * Parses raw searchParams into a validated export query. Mirrors the
 * users/catalog/enrollments parsers: invalid values are dropped individually
 * instead of rejecting the whole query, so one bad param never blocks the
 * export. An inverted range (from > to) matches nothing, so both bounds are
 * dropped as a pair — the export then covers the whole ledger.
 */
export function parseAdminPaymentsExportQuery(
  input: Record<string, unknown>,
): AdminPaymentsExportQuery {
  const shape = adminPaymentsExportQuerySchema.shape;
  const raw: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!(key in shape)) continue;
    // First value wins when a param is repeated.
    const single = Array.isArray(value) ? value[0] : value;
    if (single === undefined || single === "") continue;
    const field = shape[key as keyof AdminPaymentsExportQuery] as {
      safeParse: (v: unknown) => { success: boolean };
    };
    if (!field.safeParse(single).success) continue;
    raw[key] = single;
  }
  const query = adminPaymentsExportQuerySchema.parse(raw);
  if (query.from && query.to && query.from > query.to) {
    delete raw.from;
    delete raw.to;
    return adminPaymentsExportQuerySchema.parse(raw);
  }
  return query;
}

/**
 * `to` is an inclusive calendar day: the filter must include payments paid
 * at any time of that day, not just at UTC midnight. Bounds arrive as UTC
 * midnight from the schema above.
 */
export function endOfUtcDay(day: Date): Date {
  return new Date(day.getTime() + 86_399_999);
}
