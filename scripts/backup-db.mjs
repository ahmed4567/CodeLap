#!/usr/bin/env node
// backup-db.mjs — P7-04 portable logical backup / restore / inspect for the
// CodeLap PostgreSQL database.
//
// The app already ships two layers of production protection:
//   1. Supabase platform backups (daily snapshots / PITR) — see
//      docs/DEPLOYMENT.md §8.
//   2. This script — an on-demand, dependency-free logical snapshot that
//      works against ANY PostgreSQL the app supports (Supabase production,
//      local embedded PGlite, self-hosted) from any machine with the repo:
//      no pg_dump/pg_restore binaries required.
//
// Format: JSON holding every row of every public table with each column
// captured in PostgreSQL's own canonical text representation
// (`"col"::text`). Values round-trip exactly because the restore passes
// them back as untyped parameters, which the server coerces to the column
// type — identical to inserting literals. The schema itself is NOT in the
// file: it lives in prisma/migrations, so the documented restore path is
// "fresh database → npx prisma migrate deploy → restore data". _prisma_migrations
// rows are therefore excluded (migrate deploy owns that table); the applied
// migration list is recorded in the backup metadata for provenance.
//
// Usage:
//   node scripts/backup-db.mjs                       # backup → backups/codelap-backup-<ts>.json
//   node scripts/backup-db.mjs --list <file>         # inspect a backup (metadata + row counts)
//   node scripts/backup-db.mjs --restore <file>      # restore (target must be migrated + empty)
//   node scripts/backup-db.mjs --restore <file> --truncate   # wipe target tables first
//
// Connection: DIRECT_URL (preferred), falling back to DATABASE_URL — never
// the pooled 6543 Supabase string for restores. The local .env is loaded
// when present (real env vars always win). TLS is normalized through
// pg-connection.mjs (see src/lib/pg-connection.ts for the full story):
// `sslmode` is stripped and applied as an explicit ssl option so Supabase's
// TLS requirement and node-pg's verifying sslmode handling both work out.
//
// Exit codes: 0 success · 1 operational failure · 2 usage error.

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import pg from "pg";

import { pgConnectionOptions } from "./pg-connection.mjs";

const FORMAT_ID = "codelap-logical-backup/1";
const EXCLUDED_TABLES = new Set(["_prisma_migrations"]);
const BACKUP_DIR = "backups";
const MAX_PARAMS_PER_STATEMENT = 32_000; // stay far below the 65535 protocol limit

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

// Load .env from the repo root when present (never overrides real env vars).
try {
  if (fs.existsSync(path.join(repoRoot, ".env"))) {
    const { config } = await import("dotenv");
    config({ path: path.join(repoRoot, ".env") });
  }
} catch {
  /* dotenv is optional for this script */
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function usage() {
  process.stdout.write(`Usage:
  node scripts/backup-db.mjs                          create a backup
  node scripts/backup-db.mjs --list <file>             show backup metadata + row counts
  node scripts/backup-db.mjs --restore <file>         restore data (migrated + empty target)
  node scripts/backup-db.mjs --restore <file> --truncate   truncate target tables first

Environment: DIRECT_URL (preferred) or DATABASE_URL must point at the database.
`);
}

function parseArgs(argv) {
  const options = { mode: "backup", file: null, truncate: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--restore") {
      options.mode = "restore";
      options.file = argv[++i];
    } else if (arg === "--list") {
      options.mode = "list";
      options.file = argv[++i];
    } else if (arg === "--truncate") {
      options.truncate = true;
    } else if (arg === "--help" || arg === "-h") {
      usage();
      process.exit(0);
    } else {
      usageError(`unknown argument: ${arg}`);
    }
  }
  if ((options.mode === "restore" || options.mode === "list") && !options.file) {
    usageError(`--${options.mode} requires a file path`);
  }
  return options;
}

function usageError(message) {
  process.stderr.write(`backup-db: ${message}\n\n`);
  usage();
  process.exit(2);
}

// ---------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------

function connectionString() {
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) {
    process.stderr.write("backup-db: no DIRECT_URL or DATABASE_URL environment variable found\n");
    process.exit(1);
  }
  return url;
}

async function connect(url) {
  const client = new pg.Client({
    ...pgConnectionOptions(url),
    connectionTimeoutMillis: 10_000,
  });
  await client.connect();
  return client;
}

function describeSource(url) {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      port: parsed.port || null,
      database: parsed.pathname.replace(/^\//, ""),
      // never the password
    };
  } catch {
    return { host: null, port: null, database: null };
  }
}

async function listTables(client) {
  const result = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  return result.rows.map((row) => row.tablename).filter((name) => !EXCLUDED_TABLES.has(name));
}

async function tableColumns(client, table) {
  const result = await client.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
     ORDER BY ordinal_position`,
    [table],
  );
  if (result.rowCount === 0) {
    throw new Error(`table "${table}" has no columns visible in information_schema`);
  }
  return result.rows.map((row) => ({ name: row.column_name, dataType: row.data_type }));
}

async function primaryKeyColumns(client, table) {
  const result = await client.query(
    `SELECT kcu.column_name
     FROM information_schema.table_constraints tc
     JOIN information_schema.key_column_usage kcu
       ON kcu.constraint_name = tc.constraint_name
      AND kcu.constraint_schema = tc.constraint_schema
      AND kcu.table_schema = tc.table_schema
      AND kcu.table_name = tc.table_name
     WHERE tc.constraint_type = 'PRIMARY KEY'
       AND tc.table_schema = 'public' AND tc.table_name = $1
     ORDER BY kcu.ordinal_position`,
    [table],
  );
  return result.rows.map((row) => row.column_name);
}

async function foreignKeyEdges(client) {
  const result = await client.query(
    `SELECT child.relname AS child, parent.relname AS parent
     FROM pg_constraint c
     JOIN pg_class child ON child.oid = c.conrelid
     JOIN pg_class parent ON parent.oid = c.confrelid
     JOIN pg_namespace n ON n.oid = child.relnamespace
     WHERE c.contype = 'f' AND n.nspname = 'public' AND c.conrelid <> c.confrelid`,
  );
  return result.rows.map((row) => ({ child: row.child, parent: row.parent }));
}

/** Deterministic FK-safe table order: parents first (Kahn's algorithm). */
function topologicalOrder(tables, edges) {
  const known = new Set(tables);
  const dependents = new Map(tables.map((t) => [t, []]));
  const indegree = new Map(tables.map((t) => [t, 0]));
  for (const { child, parent } of edges) {
    if (!known.has(child) || !known.has(parent)) continue;
    dependents.get(parent).push(child);
    indegree.set(child, (indegree.get(child) ?? 0) + 1);
  }
  const ready = tables.filter((t) => (indegree.get(t) ?? 0) === 0).sort();
  const order = [];
  while (ready.length > 0) {
    const table = ready.shift();
    order.push(table);
    for (const child of dependents.get(table) ?? []) {
      indegree.set(child, indegree.get(child) - 1);
      if (indegree.get(child) === 0) {
        // insert alphabetically to keep the result deterministic
        const index = ready.findIndex((candidate) => candidate > child);
        if (index === -1) ready.push(child);
        else ready.splice(index, 0, child);
      }
    }
  }
  if (order.length < tables.length) {
    const remaining = tables.filter((t) => !order.includes(t)).sort();
    process.stderr.write(
      `backup-db: warning — FK cycle detected among [${remaining.join(", ")}]; ` +
        "appending them in alphabetical order (rows inside a cycle table must satisfy their own constraints)\n",
    );
    order.push(...remaining);
  }
  return order;
}

async function migrationList(client) {
  const result = await client.query(
    `SELECT migration_name FROM _prisma_migrations ORDER BY migration_name`,
  );
  return result.rows.map((row) => row.migration_name);
}

function packageVersion() {
  try {
    const raw = fs.readFileSync(path.join(repoRoot, "package.json"), "utf8");
    return JSON.parse(raw).version ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Backup
// ---------------------------------------------------------------------------

async function createBackup(client, url) {
  const tables = await listTables(client);
  const edges = await foreignKeyEdges(client);
  const order = topologicalOrder(tables, edges);
  const migrations = await migrationList(client).catch(() => []);

  const document = {
    format: FORMAT_ID,
    createdAt: new Date().toISOString(),
    appVersion: packageVersion(),
    source: describeSource(url),
    migrations,
    tableOrder: order,
    tables: [],
  };

  let totalRows = 0;
  for (const table of order) {
    const columns = await tableColumns(client, table);
    const primaryKeys = await primaryKeyColumns(client, table);
    const selectList = columns.map((c) => `"${c.name}"::text`).join(", ");
    const orderBy =
      primaryKeys.length > 0 ? ` ORDER BY ${primaryKeys.map((c) => `"${c}"`).join(", ")}` : "";
    const result = await client.query(`SELECT ${selectList} FROM "${table}"${orderBy}`);
    document.tables.push({
      name: table,
      columns: columns.map((c) => ({ name: c.name, dataType: c.dataType })),
      primaryKey: primaryKeys,
      rowCount: result.rowCount ?? result.rows.length,
      rows: result.rows,
    });
    totalRows += result.rows.length;
  }

  fs.mkdirSync(path.join(repoRoot, BACKUP_DIR), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 17);
  const file = path.join(BACKUP_DIR, `codelap-backup-${stamp}.json`);
  const absolute = path.join(repoRoot, file);
  fs.writeFileSync(absolute, JSON.stringify(document));
  const size = fs.statSync(absolute).size;

  process.stdout.write(`Backup written: ${file} (${(size / 1024).toFixed(1)} KiB)\n`);
  process.stdout.write(
    `Tables: ${document.tables.length} · rows: ${totalRows} · migrations: ${migrations.length}\n`,
  );
  for (const table of document.tables) {
    process.stdout.write(`  ${table.name.padEnd(24)} ${String(table.rowCount).padStart(6)} rows\n`);
  }
  process.stdout.write(`\nInspect with:    node scripts/backup-db.mjs --list ${file}\n`);
  process.stdout.write(
    `Restore with:    node scripts/backup-db.mjs --restore ${file} --truncate\n`,
  );
}

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

async function restoreBackup(client, file, truncate) {
  const raw = fs.readFileSync(path.resolve(repoRoot, file), "utf8");
  let document;
  try {
    document = JSON.parse(raw);
  } catch (error) {
    throw new Error(`file is not valid JSON: ${error.message}`);
  }
  if (document.format !== FORMAT_ID) {
    throw new Error(`unsupported backup format "${document.format}" (expected ${FORMAT_ID})`);
  }
  if (!Array.isArray(document.tables) || document.tables.length === 0) {
    throw new Error("backup contains no table data");
  }

  const existing = new Set(await listTables(client));
  const missing = document.tables.filter((t) => !existing.has(t.name)).map((t) => t.name);
  if (missing.length > 0) {
    throw new Error(
      `target database is missing tables [${missing.join(", ")}] — ` +
        "run `npx prisma migrate deploy` first (schema comes from prisma/migrations, not the backup)",
    );
  }

  // Refuse to clobber live data unless --truncate was explicit.
  if (!truncate) {
    const nonEmpty = [];
    for (const table of document.tables) {
      const count = await client.query(`SELECT COUNT(*)::int AS n FROM "${table.name}"`);
      if (count.rows[0].n > 0) nonEmpty.push(`${table.name} (${count.rows[0].n})`);
    }
    if (nonEmpty.length > 0) {
      throw new Error(
        `target is not empty: ${nonEmpty.join(", ")} — re-run with --truncate to replace it`,
      );
    }
  }

  const order = topologicalOrder(
    document.tables.map((t) => t.name),
    await foreignKeyEdges(client),
  );
  const byName = new Map(document.tables.map((t) => [t.name, t]));

  await client.query("BEGIN");
  try {
    if (truncate) {
      const names = document.tables.map((t) => `"${t.name}"`).join(", ");
      await client.query(`TRUNCATE ${names} CASCADE`);
    }

    let restoredRows = 0;
    for (const name of order) {
      const table = byName.get(name);
      const columns = table.columns.map((c) => c.name);
      const columnList = columns.map((c) => `"${c}"`).join(", ");
      const rowsPerStatement = Math.max(1, Math.floor(MAX_PARAMS_PER_STATEMENT / columns.length));
      for (let offset = 0; offset < table.rows.length; offset += rowsPerStatement) {
        const chunk = table.rows.slice(offset, offset + rowsPerStatement);
        const specs = [];
        const values = [];
        let index = 0;
        for (const row of chunk) {
          const rowPlaceholders = columns.map(() => `$${++index}`);
          specs.push(`(${rowPlaceholders.join(", ")})`);
          for (const column of columns) values.push(row[column] ?? null);
        }
        const sql = `INSERT INTO "${name}" (${columnList}) VALUES ${specs.join(", ")}`;
        await client.query(sql, values);
      }
      restoredRows += table.rows.length;
      process.stdout.write(
        `  ${name.padEnd(24)} ${String(table.rows.length).padStart(6)} rows restored\n`,
      );
    }

    // Realign sequences/identity columns so future inserts continue cleanly.
    for (const table of document.tables) {
      for (const column of table.primaryKey ?? []) {
        const seq = await client.query(`SELECT pg_get_serial_sequence($1, $2) AS seq`, [
          `"${table.name}"`,
          column,
        ]);
        if (seq.rows[0].seq) {
          await client.query(
            `SELECT setval($1, COALESCE((SELECT MAX("${column}") FROM "${table.name}"), 0) + 1, false)`,
            [seq.rows[0].seq],
          );
        }
      }
    }

    await client.query("COMMIT");
    process.stdout.write(
      `Restore complete: ${restoredRows} rows across ${document.tables.length} tables (from ${file})\n`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

function listBackup(file) {
  const document = JSON.parse(fs.readFileSync(path.resolve(repoRoot, file), "utf8"));
  if (document.format !== FORMAT_ID) {
    throw new Error(`unsupported backup format "${document.format}"`);
  }
  process.stdout.write(`Backup:       ${file}\n`);
  process.stdout.write(`Created:      ${document.createdAt}\n`);
  process.stdout.write(`App version:  ${document.appVersion ?? "?"}\n`);
  process.stdout.write(
    `Source:       ${document.source.host ?? "?"}:${document.source.port ?? ""}/${document.source.database ?? "?"}\n`,
  );
  process.stdout.write(`Migrations:   ${document.migrations.length}\n`);
  process.stdout.write(`Tables (${document.tables.length}):\n`);
  for (const table of document.tables) {
    process.stdout.write(
      `  ${table.name.padEnd(24)} ${String(table.rowCount).padStart(6)} rows · ${table.columns.length} cols · pk: ${
        table.primaryKey.join(", ") || "—"
      }\n`,
    );
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const options = parseArgs(process.argv.slice(2));

try {
  if (options.mode === "list") {
    listBackup(options.file);
    process.exit(0);
  }
  const url = connectionString();
  const client = await connect(url);
  try {
    if (options.mode === "backup") {
      await createBackup(client, url);
    } else {
      await restoreBackup(client, options.file, options.truncate);
    }
  } finally {
    await client.end();
  }
} catch (error) {
  process.stderr.write(`backup-db: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
