import { describe, expect, it } from "vitest";

import {
  buildPaymentsCsv,
  PAYMENTS_CSV_HEADERS,
  type FinancePaymentRow,
} from "@/lib/admin-finance-csv";
import { endOfUtcDay, parseAdminPaymentsExportQuery } from "@/lib/validations/admin-finance";

function paymentRow(overrides: Partial<FinancePaymentRow> = {}): FinancePaymentRow {
  return {
    paymentId: "pay-1",
    enrollmentId: "enr-1",
    paidAt: new Date("2026-12-18T14:22:00.000Z"),
    refundedAt: null,
    amount: 49,
    currency: "USD",
    method: "BANK_TRANSFER",
    status: "PAID",
    learnerName: "Demo Student",
    learnerEmail: "student@codelap.local",
    courseTitle: "UI/UX Design",
    courseSlug: "ui-ux-design",
    coursePricingModel: "PREMIUM",
    reference: "demo-receipt-001",
    note: null,
    recordedByName: "Platform Admin",
    ...overrides,
  };
}

/** Quote-aware row splitter — a mini CSV reader for the assertions below. */
function splitRowsAware(csv: string): string[] {
  const rows: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]!;
    if (ch === '"') inQuotes = !inQuotes;
    if (!inQuotes && ch === "\r" && csv[i + 1] === "\n") {
      rows.push(current);
      current = "";
      i++; // consume the \n of the terminator
      continue;
    }
    current += ch;
  }
  rows.push(current); // empty after the document's final CRLF
  return rows;
}

/** Counts fields in one row, ignoring commas inside quoted sections. */
function countFieldsAware(row: string): number {
  let inQuotes = false;
  let fields = 1;
  for (const ch of row) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) fields += 1;
  }
  return fields;
}

describe("buildPaymentsCsv", () => {
  it("writes only the header row for an empty ledger", () => {
    const csv = buildPaymentsCsv([]);
    expect(csv).toBe(`${PAYMENTS_CSV_HEADERS.join(",")}\r\n`);
    expect(csv.split("\r\n")).toHaveLength(2); // header + trailing empty line
  });

  it("renders a full PAID row: money with two decimals, ISO days, nulls empty", () => {
    const csv = buildPaymentsCsv([paymentRow()]);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      [
        "pay-1",
        "enr-1",
        "2026-12-18",
        "Demo Student",
        "student@codelap.local",
        "UI/UX Design",
        "ui-ux-design",
        "PREMIUM",
        "49.00",
        "USD",
        "BANK_TRANSFER",
        "PAID",
        "",
        "demo-receipt-001",
        "",
        "Platform Admin",
      ].join(","),
    );
  });

  it("renders a REFUNDED row with its refund date and two-decimal amounts", () => {
    const csv = buildPaymentsCsv([
      paymentRow({
        status: "REFUNDED",
        refundedAt: new Date("2026-12-20T09:00:00.000Z"),
        amount: 54.5,
        method: "CASH",
        reference: null,
      }),
    ]);
    const fields = csv.split("\r\n")[1]!.split(",");
    expect(fields[8]).toBe("54.50");
    expect(fields[10]).toBe("CASH");
    expect(fields[11]).toBe("REFUNDED");
    expect(fields[12]).toBe("2026-12-20");
    expect(fields[13]).toBe("");
  });

  it("always writes one field per header — schema and builder stay in sync", () => {
    const row = paymentRow();
    const fields = buildPaymentsCsv([row]).split("\r\n")[1]!.split(",");
    // All test values are comma- and quote-free, so split length is exact.
    expect(fields).toHaveLength(PAYMENTS_CSV_HEADERS.length);
  });

  it("quotes fields containing commas, doubling inner quotes", () => {
    const csv = buildPaymentsCsv([
      paymentRow({ courseTitle: 'Data, "Real" Stuff', note: "paid in person" }),
    ]);
    const row = csv.split("\r\n")[1]!;
    expect(row).toContain('"Data, ""Real"" Stuff"');
    // A comma inside the quoted section must not become a field separator.
    expect(countFieldsAware(row)).toBe(PAYMENTS_CSV_HEADERS.length);
  });

  it("quotes fields containing line breaks without breaking the row count", () => {
    const csv = buildPaymentsCsv([paymentRow({ note: "line one\r\nline two" })]);
    // The embedded CRLF lives inside a quoted field, so a quote-aware reader
    // sees exactly one data row after the header (plus the trailing piece).
    const rows = splitRowsAware(csv);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain('"line one\r\nline two"');
    expect(countFieldsAware(rows[1]!)).toBe(PAYMENTS_CSV_HEADERS.length);
  });

  describe("formula-injection neutralization (P7-02)", () => {
    const FORMULA_FIELDS: Array<{
      key: keyof FinancePaymentRow;
      label: string;
    }> = [
      { key: "learnerName", label: "learner name" },
      { key: "learnerEmail", label: "learner email" },
      { key: "courseTitle", label: "course title" },
      { key: "reference", label: "reference" },
      { key: "note", label: "note" },
      { key: "recordedByName", label: "recording admin" },
    ];
    const TRIGGERS = ["=cmd|'/C calc'!A0", "+SUM(A1:A2)", "-2+3", "@SUM(A1)", "\tTABS"];

    for (const { key, label } of FORMULA_FIELDS) {
      for (const payload of TRIGGERS) {
        it(`prefixes ${label} starting with ${JSON.stringify(payload[0])} with a single quote`, () => {
          const csv = buildPaymentsCsv([
            paymentRow({ [key]: payload } as Partial<FinancePaymentRow>),
          ]);
          const row = csv.split("\r\n")[1]!;
          expect(row).toContain(`'${payload}`);
          expect(row).not.toMatch(/^[^,]*[=+@]/); // no field starts a formula
        });
      }
    }

    it("does not touch benign values that begin with letters or digits", () => {
      const csv = buildPaymentsCsv([
        paymentRow({
          learnerName: "Ahmed Hassan",
          courseTitle: "2D Animation Basics",
          note: "paid by bank transfer on Monday",
        }),
      ]);
      const row = csv.split("\r\n")[1]!;
      expect(row).toContain("Ahmed Hassan");
      expect(row).toContain("2D Animation Basics");
      expect(row).not.toContain("'");
    });

    it("leaves machine-generated columns exactly as they were", () => {
      const csv = buildPaymentsCsv([paymentRow()]);
      const fields = csv.split("\r\n")[1]!.split(",");
      expect(fields[0]).toBe("pay-1");
      expect(fields[2]).toBe("2026-12-18");
      expect(fields[8]).toBe("49.00");
      expect(fields[10]).toBe("BANK_TRANSFER");
    });

    it("neutralized fields still quote correctly when they also contain commas", () => {
      const csv = buildPaymentsCsv([paymentRow({ courseTitle: "=cmd|',/C calc'!A0" })]);
      const row = csv.split("\r\n")[1]!;
      // The field is quoted (comma inside) AND quote-prefixed.
      expect(row).toContain("'=cmd|',/C calc'!A0");
      expect(countFieldsAware(row)).toBe(PAYMENTS_CSV_HEADERS.length);
    });
  });
});

describe("parseAdminPaymentsExportQuery", () => {
  it("parses a fully-specified valid query", () => {
    const query = parseAdminPaymentsExportQuery({
      q: "  student  ",
      status: "REFUNDED",
      method: "CASH",
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(query.q).toBe("student");
    expect(query.status).toBe("REFUNDED");
    expect(query.method).toBe("CASH");
    expect(query.from).toEqual(new Date("2026-12-01T00:00:00.000Z"));
    expect(query.to).toEqual(new Date("2026-12-31T00:00:00.000Z"));
  });

  it("returns an empty query for unknown or blank inputs", () => {
    const query = parseAdminPaymentsExportQuery({ q: "", unknown: "x" });
    expect(query).toEqual({});
  });

  it("drops invalid values individually, never the whole query", () => {
    const query = parseAdminPaymentsExportQuery({
      q: "x".repeat(121),
      status: "NOT_A_STATUS",
      method: "WIRE",
      from: "2026-02-31", // impossible calendar day
      to: "not-a-date",
    });
    expect(query).toEqual({});
  });

  it("rejects years outside 2000..2100 as invalid dates", () => {
    const query = parseAdminPaymentsExportQuery({ from: "1999-12-31" });
    expect(query.from).toBeUndefined();
  });

  it("drops both bounds of an inverted range instead of matching nothing", () => {
    const query = parseAdminPaymentsExportQuery({
      status: "PAID",
      from: "2026-12-31",
      to: "2026-12-01",
    });
    expect(query.from).toBeUndefined();
    expect(query.to).toBeUndefined();
    expect(query.status).toBe("PAID");
  });

  it("keeps the first value when a param is repeated", () => {
    const query = parseAdminPaymentsExportQuery({
      status: ["REFUNDED", "PAID"],
    });
    expect(query.status).toBe("REFUNDED");
  });
});

describe("endOfUtcDay", () => {
  it("covers the whole inclusive day: midnight to 23:59:59.999", () => {
    const day = new Date("2026-12-18T00:00:00.000Z");
    const end = endOfUtcDay(day);
    expect(end.getTime()).toBe(new Date("2026-12-18T23:59:59.999Z").getTime());
    expect(end.getTime() - day.getTime()).toBe(86_399_999);
  });
});
