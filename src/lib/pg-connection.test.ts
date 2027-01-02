import { describe, expect, it } from "vitest";

import { pgConnectionOptions } from "@/lib/pg-connection";

/**
 * node-pg TLS normalization (2027-01-01 production fix).
 *
 * The contract this suite pins down:
 * 1. `sslmode` never reaches pg's connection-string parser — pg would derive
 *    verifying TLS config from it (`SELF_SIGNED_CERT_IN_CHAIN` against
 *    Supabase's chain) and it overrides any `ssl` option passed alongside.
 * 2. TLS intent is preserved as an explicit `ssl` option with libpq's
 *    `sslmode=require` semantics: encrypted, not verified.
 * 3. URLs without TLS parameters (local embedded PostgreSQL) come back
 *    unchanged and stay cleartext.
 */
describe("pgConnectionOptions", () => {
  it("strips sslmode and returns an explicit no-verification ssl option", () => {
    expect(
      pgConnectionOptions(
        "postgresql://u:p@host:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require",
      ),
    ).toEqual({
      connectionString: "postgresql://u:p@host:6543/postgres?pgbouncer=true&connection_limit=1",
      ssl: { rejectUnauthorized: false },
    });
  });

  it("drops the query string entirely when sslmode was the only parameter", () => {
    expect(pgConnectionOptions("postgresql://u:p@host:5432/postgres?sslmode=require")).toEqual({
      connectionString: "postgresql://u:p@host:5432/postgres",
      ssl: { rejectUnauthorized: false },
    });
  });

  it("treats ssl=true like sslmode=require", () => {
    expect(pgConnectionOptions("postgresql://u:p@host:5432/postgres?ssl=true")).toEqual({
      connectionString: "postgresql://u:p@host:5432/postgres",
      ssl: { rejectUnauthorized: false },
    });
  });

  it("keeps local URLs without TLS parameters cleartext", () => {
    expect(pgConnectionOptions("postgresql://postgres:postgres@127.0.0.1:5433/postgres")).toEqual({
      connectionString: "postgresql://postgres:postgres@127.0.0.1:5433/postgres",
    });
  });

  it("treats sslmode=disable as no TLS", () => {
    expect(pgConnectionOptions("postgresql://u:p@host:5432/postgres?sslmode=disable&x=1")).toEqual({
      connectionString: "postgresql://u:p@host:5432/postgres?x=1",
    });
  });
});
