import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

import { pgConnectionOptions } from "./pg-connection.mjs";

// roundtrip-verify.mjs — P7-04 verification probe (P7-02 probe precedent):
// proves the logical backup script round-trips. Creates a backup of database
// A via the real CLI, applies prisma/migrations per-statement to a fresh
// database B, restores the backup into B via the real CLI, then compares the
// two databases table-by-table (columns, row counts, values).
//
// Statements are applied one at a time (rather than whole files) because the
// PGlite socket server used in development stalls on long multi-statement
// strings; against hosted Postgres whole files work, but per-statement is
// universally safe.
//
// Usage (with database B already listening and empty):
//   node scripts/roundtrip-verify.mjs
//   A_URL=… B_URL=… node scripts/roundtrip-verify.mjs

const A_URL = process.env.A_URL ?? "postgresql://postgres:postgres@127.0.0.1:5433/postgres";
const B_URL = process.env.B_URL ?? "postgresql://postgres:postgres@127.0.0.1:5434/postgres";
const CLI = path.resolve("scripts/backup-db.mjs");

function runCli(args, url) {
  const env = { ...process.env, DIRECT_URL: url };
  delete env.DATABASE_URL;
  const stdout = execFileSync("node", [CLI, ...args], { env, encoding: "utf8" });
  return stdout;
}

async function connect(url) {
  const client = new pg.Client({
    ...pgConnectionOptions(url),
    connectionTimeoutMillis: 5000,
  });
  await client.connect();
  return client;
}

async function listTables(client) {
  const result = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`,
  );
  return result.rows.map((r) => r.tablename).filter((n) => n !== "_prisma_migrations");
}

async function captureTable(client, table) {
  const columns = (
    await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
      [table],
    )
  ).rows.map((r) => r.column_name);
  const pk = (
    await client.query(
      `SELECT kcu.column_name FROM information_schema.table_constraints tc
       JOIN information_schema.key_column_usage kcu
         ON kcu.constraint_name=tc.constraint_name AND kcu.table_name=tc.table_name
       WHERE tc.constraint_type='PRIMARY KEY' AND tc.table_schema='public' AND tc.table_name=$1
       ORDER BY kcu.ordinal_position`,
      [table],
    )
  ).rows.map((r) => r.column_name);
  const selectList = columns.map((c) => `"${c}"::text`).join(", ");
  const orderBy = pk.length ? ` ORDER BY ${pk.map((c) => `"${c}"`).join(", ")}` : "";
  const rows = await client.query(`SELECT ${selectList} FROM "${table}"${orderBy}`);
  return { columns, rows: rows.rows, orderBy: Boolean(orderBy) };
}

function splitStatements(sql) {
  const withoutComments = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return withoutComments
    .split(/;\s*\n/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

async function applyMigrations(target) {
  const dirs = fs
    .readdirSync("prisma/migrations")
    .filter((d) => fs.statSync(path.join("prisma/migrations", d)).isDirectory())
    .sort();
  let statements = 0;
  for (const dir of dirs) {
    const sql = fs.readFileSync(path.join("prisma/migrations", dir, "migration.sql"), "utf8");
    for (const statement of splitStatements(sql)) {
      await target.query(statement);
      statements += 1;
    }
  }
  return { migrations: dirs.length, statements };
}

function mismatchDetails(a, b) {
  const problems = [];
  for (const table of a.keys) {
    const tableA = a.tables[table];
    const tableB = b.tables[table];
    if (!tableB) {
      problems.push(`table ${table} missing on restored database`);
      continue;
    }
    if (JSON.stringify(tableA.columns) !== JSON.stringify(tableB.columns)) {
      problems.push(`${table}: column mismatch`);
    }
    if (tableA.rows.length !== tableB.rows.length) {
      problems.push(`${table}: row count ${tableA.rows.length} ≠ ${tableB.rows.length}`);
      continue;
    }
    for (let i = 0; i < tableA.rows.length; i++) {
      if (JSON.stringify(tableA.rows[i]) !== JSON.stringify(tableB.rows[i])) {
        problems.push(`${table}: row ${i} differs`);
        break;
      }
    }
  }
  for (const table of b.keys) {
    if (!a.tables[table]) problems.push(`extra table ${table} on restored database`);
  }
  return problems;
}

const clientA = await connect(A_URL);
const clientB = await connect(B_URL);

// 2. fresh schema on B
const migrationInfo = await applyMigrations(clientB);
console.log(
  `migrations applied to target: ${migrationInfo.migrations} files / ${migrationInfo.statements} statements`,
);

// 1. backup A via the CLI
const backupOut = runCli([], A_URL);
const file = backupOut.match(/Backup written: (\S+\.json)/)?.[1];
if (!file) throw new Error("could not parse backup file name from CLI output");
console.log(`backup created: ${file} (${(fs.statSync(file).size / 1024).toFixed(1)} KiB)`);

// 3. restore into B via the real CLI (target is empty → no --truncate needed)
const restoreOut = runCli(["--restore", file], B_URL);
const restoredRows = Number(restoreOut.match(/Restore complete: (\d+) rows/)?.[1] ?? 0);
console.log(`restore CLI reports ${restoredRows} rows restored`);

// 4. compare
const snapshot = async (client) => {
  const tables = {};
  const keys = [];
  for (const table of await listTables(client)) {
    tables[table] = await captureTable(client, table);
    keys.push(table);
  }
  return { tables, keys };
};
const a = await snapshot(clientA);
const b = await snapshot(clientB);

const problems = mismatchDetails(a, b);
const totalRows = Object.values(a.tables).reduce((sum, t) => sum + t.rows.length, 0);

if (problems.length === 0) {
  console.log(
    `\nROUND-TRIP VERIFIED: ${a.keys.length} tables, ${totalRows} rows — values identical after backup + restore`,
  );
  process.exitCode = 0;
} else {
  console.error(`\nROUND-TRIP FAILED (${problems.length} problems):`);
  for (const problem of problems.slice(0, 20)) console.error(`  - ${problem}`);
  process.exitCode = 1;
}

await clientA.end();
await clientB.end();
