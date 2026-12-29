import { NextResponse } from "next/server";

import { buildPaymentsCsv } from "@/lib/admin-finance-csv";
import { listPaymentsForExport } from "@/lib/admin-finance";
import { isAppError } from "@/lib/errors";
import { requireRole } from "@/lib/guards";
import { parseAdminPaymentsExportQuery } from "@/lib/validations/admin-finance";

/**
 * Financial report export (P6-04, APP_SPEC §14.5 "export financial reports"):
 * the offline payments ledger as a CSV download.
 *
 * Route handlers do not pass through the admin layout's guard, so the ADMIN
 * role is enforced here, server-side, on every request (spec §17: secure API
 * endpoints) — guests get 401, every lower role 403.
 *
 * Query params (all optional, invalid values dropped individually):
 * `q` (learner name/email, course title/slug), `status` (PAID|REFUNDED),
 * `method` (BANK_TRANSFER|CASH|CARD|OTHER), `from`/`to` (inclusive
 * YYYY-MM-DD UTC days on paidAt).
 */
export async function GET(request: Request) {
  try {
    await requireRole("ADMIN");
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json({ error: error.code }, { status: error.status });
    }
    throw error;
  }

  const url = new URL(request.url);
  const query = parseAdminPaymentsExportQuery(Object.fromEntries(url.searchParams));
  const rows = await listPaymentsForExport(query);
  // UTF-8 BOM so Excel opens Arabic names/notes in one go instead of mojibake.
  const csv = `\uFEFF${buildPaymentsCsv(rows)}`;

  const today = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv as BodyInit, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="codelap-payments-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
