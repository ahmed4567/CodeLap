// pg-connection.mjs — plain-JS twin of src/lib/pg-connection.ts for the
// scripts/ tooling (backup-db, db-status, roundtrip-verify), which runs on
// bare node without the TS toolchain. Keep the two implementations in sync —
// src/lib/pg-connection.test.ts pins the contract.
//
// Why this exists: a `sslmode=` in a connection string makes node-pg derive
// verifying TLS configuration (`SELF_SIGNED_CERT_IN_CHAIN` against
// Supabase's chain) and it overrides any `ssl` option passed alongside,
// while a URL without TLS parameters makes pg connect in cleartext — which
// Supabase rejects (`ESSLREQUIRED`). Stripping the parameter and passing an
// explicit `ssl` option keeps TLS encrypted-not-verified — libpq's
// `sslmode=require` semantics — while URLs without TLS parameters (local
// embedded PostgreSQL) stay cleartext.
export function pgConnectionOptions(connectionString) {
  const [base = "", query = ""] = connectionString.split("?");
  const params = query.split("&").filter(Boolean);
  const tlsParams = params.filter((param) => param.startsWith("sslmode=") || param === "ssl=true");
  const wantsTls = tlsParams.length > 0 && !tlsParams.includes("sslmode=disable");
  const kept = params.filter((param) => !tlsParams.includes(param));
  const options = {
    connectionString: kept.length > 0 ? `${base}?${kept.join("&")}` : base,
  };
  if (wantsTls) {
    options.ssl = { rejectUnauthorized: false };
  }
  return options;
}
