/**
 * Connection normalization for every node-pg consumer in the repo (the app
 * runtime via src/lib/db.ts, the seed via prisma/seed.ts, and the scripts/
 * tooling via its plain-JS twin scripts/pg-connection.mjs).
 *
 * Two node-pg behaviors make a raw Supabase connection string fail in
 * production (first production debugging session, 2027-01-01):
 *
 * 1. TLS is only enabled when the connection string (or an explicit `ssl`
 *    option) asks for it — Supabase rejects cleartext with
 *    `(ESSLREQUIRED) SSL connection is required`.
 * 2. A `sslmode=` in the string makes pg derive its own TLS configuration —
 *    certificate verification against Node's bundled CA store, which
 *    Supabase's chain fails with `SELF_SIGNED_CERT_IN_CHAIN` — and it
 *    overrides any `ssl` option passed alongside.
 *
 * So the string keeps declaring intent (`sslmode=require` stays on Supabase
 * URLs — prisma migrate's engine and any libpq client enable TLS from it
 * directly), while every node-pg consumer normalizes through this helper:
 * TLS parameters are stripped from the URL and TLS is applied as an explicit
 * `ssl` option with libpq's `sslmode=require` semantics — encrypted, not
 * verified. That is the documented Supabase baseline. URLs without TLS
 * parameters (local embedded PostgreSQL in development) keep their
 * cleartext behavior unchanged.
 *
 * Verification upgrade path (sslmode=verify-full equivalent): download the
 * Supabase CA from the dashboard and pass `ssl: { ca, rejectUnauthorized: true }`
 * here — see docs/DEPLOYMENT.md §9 for the trade-offs.
 */
export interface PgConnectionOptions {
  connectionString: string;
  ssl?: { rejectUnauthorized: false };
}

export function pgConnectionOptions(connectionString: string): PgConnectionOptions {
  const [base = "", query = ""] = connectionString.split("?");
  const params = query.split("&").filter(Boolean);
  const tlsParams = params.filter((param) => param.startsWith("sslmode=") || param === "ssl=true");
  const wantsTls = tlsParams.length > 0 && !tlsParams.includes("sslmode=disable");
  const kept = params.filter((param) => !tlsParams.includes(param));
  const options: PgConnectionOptions = {
    connectionString: kept.length > 0 ? `${base}?${kept.join("&")}` : base,
  };
  if (wantsTls) {
    options.ssl = { rejectUnauthorized: false };
  }
  return options;
}
