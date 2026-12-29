import "server-only";

import { db } from "@/lib/db";
import type { FinancePaymentRow } from "@/lib/admin-finance-csv";
import type { AdminPaymentsExportQuery } from "@/lib/validations/admin-finance";
import { endOfUtcDay } from "@/lib/validations/admin-finance";

/**
 * Data layer for the payments financial-report export (P6-04, APP_SPEC §14.5).
 * Read-only; per request without caching, like the rest of the admin area,
 * so exports always reflect the live ledger.
 */

/**
 * Defensive bound only — the MVP ledger is far below this. Keeps a runaway
 * export from loading the database into one response.
 */
const EXPORT_ROW_LIMIT = 10_000;

/**
 * The offline payments ledger (D-01): one row per recorded Payment, joined
 * with its enrollment (learner + course) and the recording admin. Filters
 * mirror the enrollments area (search, status, method) plus an inclusive
 * paid-at date range; newest payments first.
 */
export async function listPaymentsForExport(
  query: AdminPaymentsExportQuery,
): Promise<FinancePaymentRow[]> {
  const clauses: Record<string, unknown>[] = [];
  if (query.q) {
    clauses.push({
      enrollment: {
        OR: [
          {
            user: {
              OR: [
                { name: { contains: query.q, mode: "insensitive" } },
                { email: { contains: query.q, mode: "insensitive" } },
              ],
            },
          },
          { course: { title: { contains: query.q, mode: "insensitive" } } },
          { course: { slug: { contains: query.q, mode: "insensitive" } } },
        ],
      },
    });
  }
  if (query.status) clauses.push({ status: query.status });
  if (query.method) clauses.push({ method: query.method });
  if (query.from) clauses.push({ paidAt: { gte: query.from } });
  if (query.to) clauses.push({ paidAt: { lte: endOfUtcDay(query.to) } });

  const rows = await db.payment.findMany({
    where: clauses.length > 0 ? { AND: clauses } : {},
    orderBy: [{ paidAt: "desc" }, { id: "asc" }],
    take: EXPORT_ROW_LIMIT,
    select: {
      id: true,
      amount: true,
      currency: true,
      method: true,
      status: true,
      paidAt: true,
      refundedAt: true,
      reference: true,
      note: true,
      enrollment: {
        select: {
          id: true,
          user: { select: { name: true, email: true } },
          course: { select: { title: true, slug: true, pricingModel: true } },
        },
      },
      recordedBy: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    paymentId: row.id,
    enrollmentId: row.enrollment.id,
    paidAt: row.paidAt,
    refundedAt: row.refundedAt,
    amount: Number(row.amount),
    currency: row.currency,
    method: row.method,
    status: row.status,
    learnerName: row.enrollment.user.name,
    learnerEmail: row.enrollment.user.email,
    courseTitle: row.enrollment.course.title,
    courseSlug: row.enrollment.course.slug,
    coursePricingModel: row.enrollment.course.pricingModel,
    reference: row.reference,
    note: row.note,
    recordedByName: row.recordedBy?.name ?? null,
  }));
}
