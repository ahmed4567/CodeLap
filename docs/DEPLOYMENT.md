# CodeLap — Production Deployment Runbook (P7-04)

How CodeLap goes from this repository to serving production traffic: **Vercel** hosts the
Next.js application, **Supabase** provides the PostgreSQL database, **Upstash Redis**
backs the rate limiter, and any SMTP provider sends password-reset email. This runbook
is written for a single operator (the owner account) and doubles as the hand-off
document for the deployment task.

The acceptance criterion for this task is one command: `npm run smoke:prod -- https://<production-url>`
exiting 0 (§3). Everything before it is setup; everything after it is keeping it alive.

## Contents

1. [Architecture & prerequisites](#1-architecture--prerequisites)
2. [Supabase production database](#2-supabase-production-database)
3. [Vercel project & environment variables](#3-vercel-project--environment-variables)
4. [Rate limiting: Upstash Redis](#4-rate-limiting-upstash-redis)
5. [Email: SMTP](#5-email-smtp)
6. [Health endpoint & production smoke test](#6-health-endpoint--production-smoke-test)
7. [Backups & restore](#7-backups--restore)
8. [Rollback](#8-rollback)
9. [Operational security notes](#9-operational-security-notes)
10. [One-time owner checklist](#10-one-time-owner-checklist)
11. [What was verified where](#11-what-was-verified-where)

---

## 1. Architecture & prerequisites

| Concern       | Service               | Notes                                                                                                                                        |
| ------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| App hosting   | Vercel                | Next.js 16 App Router; zero-config. A Vercel project already exists for this repo (PR previews have been deploying since PR #13).            |
| Database      | Supabase (PostgreSQL) | Prisma 7 via driver adapters. **Payments are collected offline** (decision D-01) — no payment webhook or gateway is part of this deployment. |
| Rate limiting | Upstash Redis (REST)  | Required in production; without it all rate limiting is a no-op ([SECURITY_REVIEW.md](SECURITY_REVIEW.md) finding #8).                       |
| Email         | SMTP via nodemailer   | Required in production for password-reset emails; otherwise they are dropped loudly (finding #1 fix).                                        |

Prerequisites: accounts (and their credentials) for GitHub (repo access), Vercel, Supabase,
Upstash, and an SMTP provider; plus Node.js ≥ 20.9 on your machine for the migration,
seed, backup, and smoke-test commands.

The application deliberately fails fast when its four required runtime variables are
missing: DB-backed pages return HTTP 500 with `Invalid or missing environment variables: …`
in the deployment logs while non-DB pages still render. Seeing that error means §3 is
incomplete, not that the app is broken.

## 2. Supabase production database

1. Create a new Supabase project (e.g. `codelap-prod`), region close to your users.
   Save the database password somewhere safe — it is needed for the connection strings.
2. From the project **Connect** dialog copy the two connection strings:
   - **Transaction pooler** (port `6543`) → `DATABASE_URL`
     (append `?pgbouncer=true&connection_limit=1&sslmode=require`; the transaction pooler
     does not support prepared statements, and the app follows the Prisma+Supabase
     guidance).
   - **Direct connection** (port `5432`) → `DIRECT_URL` (used by migrations, backups,
     and restores), with `?sslmode=require` appended.

   `sslmode=require` is mandatory on both strings. Supabase enforces TLS on every
   client connection, and the `pg` driver only enables it when the connection string
   (or an explicit `ssl` option) asks for it. Without it the pooler rejects the
   connection with `(ESSLREQUIRED) SSL connection is required` — which surfaces as
   `XX000` inside Prisma errors and 500s on every DB-backed route.

   There is a second trap, though: a `sslmode=` that reaches node-pg's
   connection-string parser makes the driver derive its own TLS configuration —
   **certificate verification against Node's bundled CA store** — and it overrides
   any `ssl` option passed alongside. Against Supabase that verification fails with
   `SELF_SIGNED_CERT_IN_CHAIN` (the chain is rooted outside Node's trust store), so
   the string alone cannot express "encrypt, don't verify" for node-pg. The repo
   therefore normalizes in code: every node-pg consumer (the app runtime via
   `src/lib/db.ts`, the seed via `prisma/seed.ts`, and the `scripts/` tooling) passes
   its URL through `pgConnectionOptions` (`src/lib/pg-connection.ts`, with a
   plain-JS twin `scripts/pg-connection.mjs`): TLS parameters are stripped from the
   string and TLS is applied as an explicit `ssl: { rejectUnauthorized: false }`
   option — libpq's `sslmode=require` semantics and the documented Supabase
   baseline. URLs without `sslmode` (local embedded PostgreSQL) keep their
   cleartext behavior. Keep `sslmode=require` on both production strings anyway:
   `prisma migrate`'s engine, `psql`, and any other libpq client enable TLS from
   it directly.

3. On your machine, put the values into the repo `.env` (gitignored):

   ```bash
   cp .env.example .env
   # fill DATABASE_URL, DIRECT_URL, AUTH_SECRET, NEXT_PUBLIC_APP_URL
   openssl rand -base64 32   # generate AUTH_SECRET (min 16 chars, enforced by src/lib/env.ts)
   ```

4. Apply the schema — the nine Prisma migrations in `prisma/migrations/`:

   ```bash
   npx prisma migrate deploy
   ```

   `prisma.config.ts` picks up `DIRECT_URL` automatically. Expected output ends with
   `9 migrations found in prisma/migrations ... applied.`

5. Seed the database (creates the three demo users — **override the admin password
   first** — plus a browsable demo catalog):

   ```bash
   # .env:
   #   ADMIN_EMAIL=you@yourdomain.com
   #   ADMIN_PASSWORD=<strong unique password>
   npm run db:seed
   ```

   The seed is idempotent. Demo content (courses, the demo student/instructor) can be
   removed later through the admin dashboard; the smoke test in §6 expects at least one
   published course to exist, so seed before the first run.

## 3. Vercel project & environment variables

The Vercel project imports the GitHub repo `ahmed4567/CodeLap` (already connected —
if you are starting from a fresh Vercel account: Add New → Project → import the repo,
framework preset Next.js, no build customization needed, add the env vars below before
the first deploy, then deploy).

Set these in **Project Settings → Environment Variables** with the **Production and
Preview** scopes each (Preview deployments only read Preview-scoped variables, so
without the Preview scope every PR preview will show the env-error pages):

| Variable                                                                 | Value                                                                                   | Where it comes from                   |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------- |
| `DATABASE_URL`                                                           | `postgresql://…pooler…:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require` | Supabase Connect dialog (§2.2)        |
| `DIRECT_URL`                                                             | `postgresql://…:5432/postgres?sslmode=require`                                          | Supabase Connect dialog (§2.2)        |
| `AUTH_SECRET`                                                            | ≥ 16 random chars, e.g. `openssl rand -base64 32`                                       | generated locally (§2.3)              |
| `NEXT_PUBLIC_APP_URL`                                                    | the final production URL, e.g. `https://your-domain.com`                                | your domain / the Vercel-assigned URL |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`                    | see §4                                                                                  | Upstash console                       |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `EMAIL_FROM` | see §5                                                                                  | your SMTP provider                    |
| `LOG_LEVEL`                                                              | `info` (default) or `warn`                                                              | optional                              |

Notes:

- `NEXT_PUBLIC_APP_URL` is baked into the build (canonical links, sitemap URLs, OG tags,
  certificate QR codes). Set it to the URL users will actually visit. If you later attach
  a custom domain, update this variable and redeploy — otherwise the sitemap and QR
  codes keep pointing at the old URL.
- Seed variables (`ADMIN_*`, `STUDENT_*`, `INSTRUCTOR_*`) are **not** needed on Vercel —
  seeding runs from your machine (§2.5).
- After setting variables, **redeploy** (Deployments → latest production deployment →
  ⋯ → Redeploy, or push any commit to `main`). Environment variables are read at
  runtime except `NEXT_PUBLIC_APP_URL` which is compile-time.

## 4. Rate limiting: Upstash Redis

1. Create a Redis database in Upstash (same region as the Supabase project) — the free
   tier is sufficient for MVP traffic.
2. Copy the **REST URL** (`https://…upstash.io`) and the **read/write token** from
   the database page into the Vercel env vars (`UPSTASH_REDIS_REST_URL`,
   `UPSTASH_REDIS_REST_TOKEN`) and redeploy.

The app already calls the limiter on every mutating action (login per-email/per-IP,
registration, reset, all 29 server actions); the Redis variables just make it live.
Without them the limiter is a documented no-op — acceptable only while you trust the
traffic profile (SECURITY_REVIEW.md §3 #8).

## 5. Email: SMTP

Set the five `SMTP_*` variables from any provider (Resend, Postmark, SES SMTP,
Gmail app-password, …) and redeploy. Verify with the real flow: log out, open
`/en/forgot-password`, submit a real address, and confirm delivery. Without SMTP in
production, reset emails are dropped with a server-side error log entry by design —
users cannot reset passwords until this is configured (D-02).

## 6. Health endpoint & production smoke test

`GET /api/health` (public, unauthenticated) is the deployment's single probe point:
`200 {"status":"ok","db":"up"}` when the runtime env vars and the database connection
are both live, `503 {"status":"unhealthy","db":"down"}` otherwise. Use it for any
uptime monitor (this is also the hook for P7-05 monitoring).

The **production smoke test** is the acceptance criterion for P7-04:

```bash
npm run smoke:prod -- https://your-production-url.vercel.app
# or: node scripts/production-smoke.mjs https://… [--json] [--timeout 15000]
```

It runs 14 unauthenticated checks against the deployed site:

| Check                                              | What it proves                                               |
| -------------------------------------------------- | ------------------------------------------------------------ |
| `health`                                           | env vars + DB connection live on the deployment              |
| `home-en`, `home-ar`                               | both locales render their hero copy with correct `dir`       |
| `catalog`                                          | seeded courses are visible to guests                         |
| `sitemap`                                          | sitemap.xml serves entries with hreflang alternates          |
| `course-details`                                   | a published course renders with Course JSON-LD               |
| `pricing`                                          | pricing page renders                                         |
| `login-noindex`                                    | auth pages are `noindex`                                     |
| `robots`                                           | private areas disallowed, sitemap linked                     |
| `hero-svg`                                         | SVG illustrations serve as `image/svg+xml`                   |
| `guest-guard-en-admin`, `guest-guard-en-dashboard` | unauthenticated users are redirected away from private areas |
| `cert-pdf-404`, `verify-404`                       | unknown certificate IDs degrade to 404s, never 500s          |

Exit code 0 = pass. Example output:

```
PASS  health            GET /api/health → 200 {status:"ok", db:"up"}  (142 ms)
...
14/14 checks passed — production smoke test PASSES ✅  ·  total request time 1.9 s
```

Run it after every §3 redeploy, after every Supabase maintenance window, and as part of
P7-05's monitoring story (a scheduled uptime check on `/api/health` plus this suite
after incidents).

## 7. Backups & restore

Two independent layers — keep both.

### Layer 1 — Supabase platform backups

| Plan              | What you get                                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free              | No scheduled backups — you must run Layer 2 yourself                                                                                                      |
| Pro ($25/mo)      | Daily backups kept for 7 days, downloadable from the dashboard                                                                                            |
| Pro + PITR add-on | Restore to any point in time; RPO ≈ 2 minutes (WAL archiving). ~$100/mo (7-day), ~$200 (14-day), ~$400 (28-day). Enabling PITR replaces the daily backups |

Recommended for the MVP: **Pro plan (daily, 7-day retention) as the primary layer**, plus
Layer 2 files stored outside Supabase (your machine / cloud drive / private repo) as the
independent copy. Add PITR when the platform starts taking real payment records (still
offline-recorded today, D-01) or user data you cannot afford to lose up to 24h of.
Supabase restores happen in the dashboard (Database → Backups); a restore can be applied
to the original project or to a **new project** (duplicate-project flow) which you then
repoint in Vercel env vars.

### Layer 2 — `npm run db:backup` (portable logical snapshot)

```bash
npm run db:backup                     # → backups/codelap-backup-<timestamp>.json (gitignored)
npm run db:backup -- --list backups/codelap-backup-….json   # inspect metadata + row counts
```

The script is pure Node (uses the `pg` driver — no `pg_dump` binaries needed), runs
against `DIRECT_URL`, and captures **every public table as a single JSON file** with
values in PostgreSQL's own canonical text representation, in FK-safe table order with
deterministic row ordering. The schema itself is not in the file — it lives in
`prisma/migrations` — so the full restore path onto a fresh database is:

```bash
# on the repo checkout, pointing DIRECT_URL at the (fresh or existing) database:
npx prisma migrate deploy                                   # 1. schema from the repo
npm run db:restore -- backups/codelap-backup-….json         # 2. data (refuses non-empty targets)
npm run db:restore -- backups/codelap-backup-….json --truncate   # …or explicitly replace data
```

Restore validates that every table in the file exists on the target first, runs inside
one transaction, realigns any serial/identity sequences, and reports rows restored per
table. `_prisma_migrations` is deliberately excluded (migrate deploy owns it); the
applied-migration list is recorded in the backup metadata for provenance.

**Verification status:** the full cycle (backup → fresh migrated database → restore →
table-by-table value comparison) was verified in the sandbox on the seeded database —
25 tables, 177 rows, byte-identical values after restore (§11).

**Schedule suggestion** (no automation ships with the MVP): run `npm run db:backup`
before any risky change (schema migration, bulk admin edits) and weekly in steady
state; copy the file off-machine immediately — it is a self-contained JSON document.

## 8. Rollback

Two independent rollback axes; combine them deliberately:

- **App-only bad deploy** (build error, broken UI): Vercel dashboard → Deployments →
  production deployment → **Instant Rollback** to the previous production deployment
  (Hobby plan rolls back one step; Pro/Enterprise can pick any). No DB action needed.
- **Bad data / lost data**: restore §7 — Supabase restore (platform backup / PITR /
  duplicate-project) or `db:restore --truncate` from a Layer-2 file into a **new**
  database, then repoint `DATABASE_URL`/`DIRECT_URL` in Vercel and redeploy. Restoring
  in place is faster but replaces current data — for anything but the last-resort case,
  restore to a new project first so the incident state stays inspectable.
- Ordering rule for mixed incidents: fix the database first, then roll the app back —
  a newer app talking to older data is usually fine; the reverse can corrupt data
  (e.g. an old client writing rows the new schema no longer understands).

## 9. Operational security notes

- Secrets live in exactly two places: your gitignored `.env` (migrations/seed/backup
  commands) and the Vercel project env vars (runtime). Never in commits, PRs, or
  support tickets. `AUTH_SECRET` ≥ 16 chars is enforced by `src/lib/env.ts`.
- The app connects to Supabase as the table owner, so PostgreSQL RLS is bypassed by
  design — authorization is enforced **in the application layer** (29 server actions,
  API routes, layout guards; verified in the P7-02 authz matrix). If you ever expose the
  database directly (e.g. Supabase Data API or a SQL editor for non-owner staff), add
  real RLS policies first (SECURITY_REVIEW.md #13).
- `LOG_LEVEL=info` (default) keeps structured JSON logs in Vercel's log drain; set
  `warn` if the volume is noisy. Password-reset tokens are never logged in production.
- Suspended users are blocked at sign-in and on every request (live DB re-validation);
  admin-driven suspension from `/en/admin/users` is the incident-response lever.
- The health endpoint is intentionally public and unthrottled — it returns no user data.
- Database TLS is always on in production: `sslmode=require` on both strings (§2.2),
  with the node-pg consumers enforcing it in code. Verification is off by default:
  `rejectUnauthorized: false` is libpq's `sslmode=require` semantics — encrypted,
  not verified — and the documented Supabase baseline; it is not "SSL disabled".
  The verification upgrade path (the `sslmode=verify-full` equivalent): download the
  Supabase CA (Settings → Database → SSL configuration) and return
  `ssl: { ca, rejectUnauthorized: true }` from `pgConnectionOptions` — that helper
  is the single place to change for every consumer. Two footguns to remember:
  node-pg turns a string-level `sslmode` into verification and it overrides any
  programmatic `ssl` option, and a local antivirus or corporate proxy re-signing
  TLS (also `SELF_SIGNED_CERT_IN_CHAIN`, but the issuer name on the failing
  handshake betrays it) is fixed with `NODE_EXTRA_CA_CERTS`, not by touching the
  app.

## 10. One-time owner checklist

Everything that requires owner accounts (cannot be done from the development
environment). In order:

- [ ] Create the Supabase production project (§2.1) and copy both connection strings
- [ ] Run `npx prisma migrate deploy` (9 migrations) and `npm run db:seed` with a strong `ADMIN_PASSWORD` (§2.4–2.5)
- [ ] Set all env vars in Vercel for **both Production and Preview** scopes (§3) — the four required ones first (`DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`)
- [ ] Redeploy `main` in Vercel (§3)
- [ ] Add Upstash Redis vars (§4) and redeploy
- [ ] Add SMTP vars (§5) and test the forgot-password flow end to end
- [ ] Run `npm run smoke:prod -- https://<production-url>` until **14/14 pass** (§6) — the P7-04 acceptance criterion
- [ ] Subscribe Supabase to the Pro plan for daily backups (§7) and take the first `npm run db:backup` off-machine copy
- [ ] Optional: custom domain → update `NEXT_PUBLIC_APP_URL` → redeploy → re-run the smoke test

When the smoke test passes, P7-04 is complete; hand the `/api/health` URL to an uptime
monitor as the first step of P7-05 (monitoring + final documentation).

## 11. What was verified where

Verified in the development sandbox (this repo, embedded PostgreSQL):

- `/api/health`: 200/`ok`/`db:up` with a live database and 503/`unhealthy` when the DB
  is unreachable; build stays green with zero env vars (the lazy-env/Prisma-proxy
  pattern from PR #13 preserved — `force-dynamic` prevents any build-time evaluation).
- `production-smoke.mjs`: all 14 checks green against a production build served by
  `next start` on the seeded database; `--json`, `--timeout`, and usage errors behave
  as documented; failure exit codes confirmed.
- `backup-db.mjs`: full round-trip — fresh backup of the seeded DB (25 tables, 177
  rows), schema replay from `prisma/migrations` onto a fresh second database, CLI
  restore, and table-by-table value comparison: **identical**. `--list` and the
  non-empty-target refusal (`--truncate` required) exercised.
- Typecheck, lint, unit tests (300), E2E suite, and the zero-env production build were
  all green on this branch (see the PR body for the exact numbers).

Cannot be verified from the development environment (owner actions): Supabase/Vercel
console flows, custom domains, Upstash/SMTP provisioning, and the production smoke run
against the live URL — hence §10.

**Post-production addendum (2027-01-01):** the sandbox could never catch the TLS issue —
embedded PostgreSQL speaks cleartext on localhost, while Supabase enforces TLS on
every client connection. First production smoke run at `codelap-chi.vercel.app`:
7/14, with every DB-backed route failing on `(ESSLREQUIRED) SSL connection is
required` — fixed by appending `sslmode=require` to both connection strings (§2.2, §3).
That fixed the cleartext rejection but exposed the second half of the trap: node-pg
derived *verifying* TLS from the string-level `sslmode`, and the pooler's chain failed
Node's CA check (`SELF_SIGNED_CERT_IN_CHAIN`). Final architecture (PR #30):
`sslmode=require` stays on the strings — `prisma migrate`'s engine and libpq clients
read it directly — while every node-pg consumer normalizes through
`pgConnectionOptions`: the parameter is stripped and TLS is applied as an explicit
`ssl: { rejectUnauthorized: false }` (encrypted, not verified — libpq `require`
semantics). The contract is pinned by `src/lib/pg-connection.test.ts`; local
development (no `sslmode` in the URL) is unaffected.
