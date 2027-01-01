// db-status.mjs — quick DB state probe used during sandbox recovery
// (run via with-pg.sh so cwd is the repo root and pg resolves from node_modules)
import pg from "pg";

import { pgConnectionOptions } from "./pg-connection.mjs";

const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/postgres";
const client = new pg.Client({
  ...pgConnectionOptions(url),
  connectionTimeoutMillis: 5000,
});
await client.connect();
const mig = await client.query(
  `SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY migration_name`,
);
console.log("migrations applied:", mig.rowCount);
for (const r of mig.rows) console.log(" -", r.migration_name, "| finished:", r.finishedAt ? "yes" : "NO");
const tables = await client.query(
  `SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`,
);
console.log("tables:", tables.rows.map((r) => r.tablename).join(", "));
await client.end();
