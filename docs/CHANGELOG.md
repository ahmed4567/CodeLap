# Changelog

Notable changes to CodeLap, newest first. Task-level detail and per-PR
histories live in `docs/TASK_TRACKER.md`.

## 2026-12-31 — PR #28 merged; first production smoke run (P7-04)

- **PR #28 merged into `main`** (merge commit `cecad479`): the P7-04
  deployment tooling is live on main — `GET /api/health`,
  `npm run smoke:prod`, the portable backup/restore scripts, and the
  `docs/DEPLOYMENT.md` runbook. Verified before merge on the branch tree:
  `tsc --noEmit` clean, 300/300 unit tests.
- **First production smoke run — https://codelap-chi.vercel.app → 7/14.**
  The deployment is up and serving traffic: localized heroes (en/ar),
  login noindex, robots.txt, the SVG hero illustrations, and the guest
  guards on `/en/admin` + `/en/dashboard` all pass. The seven failures
  share one root: the runtime database wiring on the Vercel project is
  missing — `/api/health` 404'd (the deployed build predated the merge;
  Vercel rebuilds main on the merge) and every DB-backed route (catalog,
  pricing, sitemap, verify, certificate PDF) returns 500.
- **Remaining for P7-04 completion — the owner's one-time console steps**
  (runbook §2–3/§10): set `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`,
  and `NEXT_PUBLIC_APP_URL=https://codelap-chi.vercel.app` in the Vercel
  project (Production + Preview scopes); run `npx prisma migrate deploy`
  and `npm run db:seed` against the production database from a local
  machine with a strong `ADMIN_PASSWORD`; redeploy main; then
  `npm run smoke:prod -- https://codelap-chi.vercel.app` until 14/14 —
  that live run is the acceptance criterion. If the env vars are set and
  DB routes still 500: check that the Supabase project is not paused
  (the free tier pauses after inactivity) and that the pooler connection
  string carries `?pgbouncer=true&connection_limit=1`.

## 2026-12-30 — Production deployment tooling (P7-04)

- **Runbook** (`docs/DEPLOYMENT.md`): end-to-end production deployment —
  Supabase prod project (transaction-pooler `DATABASE_URL`, direct
  `DIRECT_URL`), `prisma migrate deploy` + strong-`ADMIN_PASSWORD` seed,
  the Vercel env-var table (Production + Preview scopes), Upstash Redis,
  SMTP, backups (Supabase daily/PITR tiers + the portable script),
  rollback axes, operational security notes, and the one-time owner
  checklist. The acceptance criterion is one command:
  `npm run smoke:prod -- https://<production-url>` exiting 0.
- **`GET /api/health`**: public liveness + database probe (200
  `{"status":"ok","db":"up"}` / 503 `{"status":"unhealthy","db":"down"}`) —
  `force-dynamic`, rides the lazy env/Prisma proxy, proves the deployment's
  env wiring in a single request. Monitoring hook for P7-05.
- **`npm run smoke:prod`** (`scripts/production-smoke.mjs`): 14
  unauthenticated checks — health wiring, both locales, seeded catalog,
  sitemap + hreflang, Course JSON-LD, guest guards on private areas,
  graceful 404s on unknown certificate IDs; timings, `--json` output,
  CI-friendly exit codes. Verified 14/14 against `next start` on the
  seeded database.
- **`npm run db:backup` / `db:restore`** (`scripts/backup-db.mjs`):
  portable logical backup as one self-contained JSON file — pure Node (no
  pg_dump), values in PostgreSQL's canonical text representation, FK-safe
  deterministic order, transactional restore with sequence realignment.
  Round-trip verified: 25 tables / 177 rows identical after restore into a
  freshly migrated second database (`scripts/roundtrip-verify.mjs`).
- README gained a production-deployment section; `.env.example` gained
  production annotations; `backups/` is gitignored. 300/300 unit tests,
  16/16 E2E, zero-env build green. Remaining for completion: the owner's
  one-time console steps + the live smoke run (runbook §10).

## 2026-12-30 — Performance + SEO (P7-03)

- **Metadata**: locale-aware default title + description, the
  `%s — CodeLap` title template (hardcoded suffixes stripped from 19 pages),
  Open Graph + Twitter card defaults, and `metadataBase` from
  `NEXT_PUBLIC_APP_URL` — all in the root `[locale]` layout. Catalog,
  pricing, and course-details pages emit locale-aware titles/descriptions
  with canonical + hreflang (en/ar) alternates and per-page OG.
- **Structured data**: JSON-LD via pure builders in `src/lib/seo.ts` and the
  server component `src/components/seo/json-ld.tsx` — Organization + WebSite
  on the home page; schema.org Course on course details with the offer
  derived server-side (FREE → 0, PREMIUM → stored price, SUBSCRIPTION →
  category-only).
- **`sitemap.xml`** (dynamic + hourly cached course refs): home/courses/pricing
  and every PUBLISHED course in both locales with hreflang alternates and
  lastModified. **`robots.txt`**: public content crawlable; `/api/` and the
  locale-prefixed private areas (`/*/admin`, `/*/learn`, `/*/dashboard`,
  `/*/notifications`, the four auth pages) disallowed.
- **Images**: the never-committed hero PNGs (404 since the landing replica
  landed) are replaced by flat SVG illustrations
  (`public/images/edura-student.svg`, `edura-success.svg`) — tiny,
  resolution-independent, text-pushable; hero `priority`, success card
  lazy-loads. Private areas (admin, student, notifications, auth pages)
  are now `noindex`.
- 12 new unit tests (`src/lib/seo.test.ts`) → **300/300 passing**; `tsc` and
  `eslint` clean; zero-env production build green; live smoke (robots,
  sitemap, JSON-LD, canonical/hreflang, SVGs) and **16/16 E2E** specs green.

## 2026-12-30 — Security review + hardening (P7-02)

- **`docs/SECURITY_REVIEW.md`** — the full P7-02 review: authorization
  matrix for all 29 server actions and both API routes (passes), a
  19-item findings register with severity and disposition, the production
  deployment requirements, and the residual-risk statement.
- **3 HIGH findings fixed**: the SMTP-less password-reset fallback no longer
  logs the raw reset token in production; a password stamp
  (`src/lib/session-stamp.ts`) in the JWT invalidates every session issued
  before a password reset; the login throttle now runs per-IP alongside
  per-email (closes password spraying).
- **4 medium fixes**: timing-equalized login for unknown emails (dummy
  bcrypt compare); OWASP CSV formula-injection neutralization on the
  six user-influenced columns of the payments export; HTML escaping for
  every interpolated value in the hand-built emails; the `progress`
  rate-limit bucket wired into the five previously unthrottled learning
  actions (with `rate_limited` reported accurately instead of a mislabeled
  `not_found`).
- 44 new unit tests → **288/288 passing**; `tsc --noEmit` and `eslint .`
  clean.

## 2026-12-30 — E2E critical flows + CI pipeline definition (P7-01)

- **`tests/e2e/p7-01-critical-flows.spec.ts`** — 4 self-contained
  Playwright specs covering the whole critical path in a real browser
  against the production build and the live database: register (auto
  sign-in, wrong-password rejection, Arabic RTL), enroll (guest CTA →
  learner enrolls in the free course, Arabic RTL pages), the full
  learner journey (note + bookmark → all 12 lessons completed → the
  randomized final quiz answered by prompt → 100% → course completion →
  certificate verified publicly at `/verify/<code>` + PDF download), and
  the offline-payment loop (decision D-01: an admin records the
  collected USD 49.00 payment granting the premium course to the
  learner, who immediately gains access).
- Every test registers its own fresh `e2e-<timestamp>@codelap.local`
  learner, so the suite is rerunnable against a persistent database
  and isolated by construction.
- **`docs/ci.workflow.yml`** — the GitHub Actions pipeline definition
  (the repository's ci.yml had been empty; the automation cannot write
  under `.github/workflows/`): a quality job (typecheck, lint, 244 unit
  tests) and an E2E job with a postgres service (migrate → seed →
  build → Playwright, artifacts uploaded on failure). Activating CI is
  a one-time copy of this file to `.github/workflows/ci.yml` — see the
  header comment.
- Verified: 16/16 E2E specs green on a freshly seeded database,
  typecheck/lint/unit tests all clean, production build green.

## 2026-12-29 — Financial report export (P6-04); Phase 6 complete

- **`GET /api/admin/payments/export`** — the offline payments ledger
  (decision D-01: payments collected offline) as a CSV download: 16
  columns covering the payment, its enrollment, the learner, the course,
  amount/currency/method/status, the refund date, reference, note, and
  the recording admin. ADMIN-only, enforced server-side on every
  request — route handlers bypass the admin layout's guard, so the role
  check is self-contained (guests 401, every lower role 403).
- **Filters** — `q` (learner name/email, course title/slug), `status`
  (PAID|REFUNDED), `method`, and inclusive `from`/`to` UTC days on the
  paid date; invalid values drop individually (the catalog parser
  pattern), an inverted range drops both bounds.
- **RFC 4180 CSV** — comma/quote/newline escaping with quotes doubled,
  two-decimal money, ISO days, CRLF rows, and a UTF-8 BOM so Excel opens
  Arabic content in one pass; the builder is a pure, unit-tested
  module.
- **"Export payments CSV" button** on the admin enrollments header,
  localized in English + Arabic.
- 13 new unit tests (244/244 passing); typecheck, lint, production
  build, and live-database HTTP smoke all green.

## 2026-12-29 — Reviews & notifications UI (P6-05); README test credentials

- **Moderation queue `/[locale]/admin/reviews`** — the P6-05 backend
  (merged as PR #18) gets its operator UI: search, status filter, sort, and
  pagination round-trip through the URL; approve/reject are single-click
  reversible decisions, delete takes a two-step confirm; every decision
  recomputes the public rating and refreshes the catalog cache.
- **Announcements `/[locale]/admin/announcements`** — an ADMIN composes a
  title + body and broadcasts an in-app notification to every ACTIVE user
  with announcements enabled; a recap lists the recent broadcasts with
  recipient counts.
- **Course-page reviews section** — APPROVED reviews render publicly with
  the star display and a helpful-vote toggle (hidden for the review's
  author); enrolled learners get their own-review block: status badge,
  edit form (editing re-submits for moderation), and two-step delete.
- **Notifications inbox `/[locale]/notifications` + header bell** — the
  recipient's rows render in the viewer's locale at read time; per-item and
  mark-all-read; email-preference toggles; the header shows the unread
  count for every signed-in user.
- **README test credentials** — the three roles (ADMIN / INSTRUCTOR /
  STUDENT) in a credentials table with `.env` overrides; the seed now
  creates the demo INSTRUCTOR user (instructor tools remain Phase 8 per
  the owner's end-of-project instruction).
- i18n for all of the above in English + Arabic (ICU plurals).

## 2026-12-28 — Admin course + category management (P6-03)

- **Courses area `/[locale]/admin/courses`** — list with search
  (title/slug/instructor), category/status/pricing filters, and sorts; a
  create page (new courses always start DRAFT); and a detail page with
  stats, the stored curriculum, the edit form, publication controls, and
  guarded deletion.
- **Publication status controls catalog visibility** (the acceptance
  criterion) — publish/unpublish/archive transitions are enforced by a
  pure server-side policy, and the real-browser E2E proves a published
  course appears in the public catalog and 404s the moment it is
  unpublished. Every course/category mutation refreshes the public catalog
  cache (`updateTag("courses")`).
- **Server actions with the full guard chain** — ADMIN-only enforced
  server-side, rate-limited, zod-validated (kebab slugs, line lists,
  plain-string money with a cross-field premium-needs-price rule);
  unique-slug races report `duplicate`; category existence is checked.
- **Integrity rules** — courses with enrollments can never be deleted
  (protecting learner progress, certificates, and the offline-payment
  ledger; archive instead), and categories with assigned courses can never
  be deleted.
- **Categories area `/[locale]/admin/categories`** — list/create/detail
  with search, sort, pagination, the featured flag, ordering, and
  two-step-confirm deletion.
- **Instructor role (owner instruction)** — recorded as Phase 8 tasks
  P8-01..P8-03 to be built at the end of the project: instructors will
  update their own courses, grade exams, and provide quizzes for sessions.
- **Tests & verification** — 197/197 unit tests (18 new) and 7/7 Playwright
  E2E tests in a real browser, with a committed `playwright.config.ts` and
  the spec under `tests/e2e/`, in English and Arabic.

## 2026-12-28 — Admin enrollments + offline payments (P6-06, decision D-01)

**Decision D-01 resolved:** payments are collected offline and admins update the
courses users bought through the admin dashboard — no payment gateway for the MVP.

- **`payments` table (migration `20261228000000_offline_payments`)** — one
  offline payment per enrollment (unique `enrollmentId`): amount
  `Decimal(10,2)`, currency (USD in the MVP), method
  (`BANK_TRANSFER | CASH | CARD | OTHER`), reference/note, status
  (`PAID | REFUNDED`), paid/refunded timestamps, and the recording admin
  (`recordedById`, ON DELETE SET NULL) as the audit trail. Deleting an
  enrollment cascades its payment.
- **Admin enrollments area `/[locale]/admin/enrollments`** — list with
  search / enrollment-status / payment-state filters, sorts, pagination;
  grant-course page (payment section auto-fills the course price; "Grant
  course" shortcut on the user detail page); detail page with enrollment
  status override, payment record/edit, two-step-confirm refund, and delete.
- **Server actions with the full guard chain** — ADMIN-only enforced
  server-side, rate-limited, zod-validated money and real calendar dates,
  duplicate (userId, courseId) enrollment reported, grant + payment written in
  one transaction.
- **Admin overview revenue is live** — sum of PAID payments (this month
  included), refunds excluded, count footnote; the "no payments yet" note
  renders only while none exist.
- **Seed** — the demo student "bought" the premium UI/UX course by bank
  transfer (USD 49) so the ledger and revenue have real rows.
- **Tests & verification** — 169/169 unit tests; migration byte-identical to
  `prisma migrate diff`; live PostgreSQL 19 HTTP + DB-layer smoke; real-browser
  Playwright E2E driving every write path (grant → duplicate rejection →
  edit → refund → status override → delete) in English and Arabic.

Phase-5 tasks P5-02/P5-03/P5-04 are deferred post-MVP under offline collection;
P5-05 (paid-content access) is covered by the existing enrollment-gated
validation.
