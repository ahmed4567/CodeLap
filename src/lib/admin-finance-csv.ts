/**
 * Pure CSV builder for the payments financial report (P6-04, APP_SPEC §14.5
 * "export financial reports"). No database and no server-only imports, so
 * every behavior is unit-testable. Follows RFC 4180: fields containing
 * commas, double quotes, or line breaks are double-quoted with inner quotes
 * doubled, and rows end with CRLF. Money is written with a dot decimal
 * separator and exactly two decimals; dates as ISO calendar days — the CSV
 * is a data interchange format, never a localized presentation layer.
 */

export interface FinancePaymentRow {
  paymentId: string;
  enrollmentId: string;
  paidAt: Date;
  refundedAt: Date | null;
  amount: number;
  currency: string;
  method: string;
  status: "PAID" | "REFUNDED";
  learnerName: string;
  learnerEmail: string;
  courseTitle: string;
  courseSlug: string;
  coursePricingModel: string;
  reference: string | null;
  note: string | null;
  recordedByName: string | null;
}

export const PAYMENTS_CSV_HEADERS = [
  "Payment ID",
  "Enrollment ID",
  "Paid At",
  "Learner",
  "Learner Email",
  "Course",
  "Course Slug",
  "Pricing",
  "Amount",
  "Currency",
  "Method",
  "Status",
  "Refunded At",
  "Reference",
  "Note",
  "Recorded By",
] as const;

const CRLF = "\r\n";

function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatAmount(amount: number): string {
  return amount.toFixed(2);
}

/** Builds the full CSV document for the payments ledger, header included. */
export function buildPaymentsCsv(rows: readonly FinancePaymentRow[]): string {
  const lines = [
    PAYMENTS_CSV_HEADERS.map(escapeCsvField).join(","),
    ...rows.map((row) =>
      [
        row.paymentId,
        row.enrollmentId,
        isoDate(row.paidAt),
        row.learnerName,
        row.learnerEmail,
        row.courseTitle,
        row.courseSlug,
        row.coursePricingModel,
        formatAmount(row.amount),
        row.currency,
        row.method,
        row.status,
        row.refundedAt ? isoDate(row.refundedAt) : "",
        row.reference ?? "",
        row.note ?? "",
        row.recordedByName ?? "",
      ]
        .map(escapeCsvField)
        .join(","),
    ),
  ];
  return lines.join(CRLF) + CRLF;
}
