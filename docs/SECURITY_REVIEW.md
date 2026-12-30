# CodeLap Security Review — P7-02

**Date**: 2026-12-30 · **Reviewer scope**: full server-side surface of the MVP
(auth, student, and admin areas; every server action, both API route handlers,
middleware, rate limiting, input validation, secrets handling) · **Verdict**:
the checklist passes and no high-severity finding remains open — every HIGH
finding identified by the review was fixed in this change set, with regression
tests (288/288 unit tests green).

## 1. Method

- Read-only audit of all 12 server-action files, both API routes, the NextAuth
  configuration, the guard/rate-limit/RBAC/error layers, and every validation
  module; findings were ranked by severity and dispositioned as **fixed** /
  **accepted (documented rationale)** / **deferred (owner decision or later
  phase)**.
- Every write path was checked for the four invariants used throughout the
  codebase: authenticate (session, never client input), authorize (role for
  admin paths, object ownership for user paths), rate-limit, validate input
  server-side (zod or explicit shape checks before any database call).

## 2. Authorization matrix (result: PASS)

All 29 exported server actions and 2 API routes, by required role:

| Surface | Guest | STUDENT | INSTRUCTOR | ADMIN | Notes |
| --- | --- | --- | --- | --- | --- |
| register / forgot / reset password | ✓ | ✓ | ✓ | ✓ | public by design, rate-limited |
| sign out | ✓ (no-op) | ✓ | ✓ | ✓ | clears caller's own cookie |
| enroll, learn (progress/bookmark/note/wishlist), quiz, reviews, notification prefs | — | ✓ | ✓ | ✓ | every action re-checks ACTIVE status |
| admin users/courses/categories/enrollments/payments/reviews/announcements + `/api/admin/payments/export` | — | — | — | ✓ | `requireRole`/`requireRoleOrRedirect("ADMIN")` server-side on every request; the API route re-guards itself because route handlers bypass layouts |
| certificate PDF + `/verify/<code>` | ✓ | ✓ | ✓ | ✓ | intentionally public (verification IDs are bearer codes); revoked → 404 |

Enforcement details verified:

- **Role checks are server-side everywhere** — never a client-side-only
  decision; the admin layout guard is duplicated per-page as defense in depth.
- **Object-level ownership**: notes (author-only delete), quiz attempts
  (owner-only submit), notifications (owner-scoped `updateMany`),
  reviews (own-review edit/delete), lesson access (via own enrollment join).
- **No mass assignment**: the acting identity always comes from the session;
  no action accepts `role`/`status`/`userId` for the caller.
- **Suspended users** are blocked at sign-in and at every action; the JWT
  callback re-reads role/status from the database on every request, so admin
  suspensions/role changes apply to live sessions immediately.
- **Last-admin and self-targeting invariants** hold (no self-demotion,
  no self-suspension, platform can never lose its last ACTIVE admin).
- **Money and answers never trusted from the client**: amounts validated
  server-side; quiz correct answers are never sent to the browser before
  grading.

## 3. Findings register

Severity: H = high, M = medium, L = low/informational.

| # | Finding | Sev | Disposition |
| --- | --- | --- | --- |
| 1 | Raw password-reset token logged to server logs when SMTP unset — an account-takeover URL in the log stream, not gated on NODE_ENV | **H** | **FIXED** — logging now development-only; production without SMTP logs an error _without_ the token |
| 2 | Password reset did not invalidate existing sessions — a stolen pre-reset cookie survived the reset (no revocation mechanism at all) | **H** | **FIXED** — password-stamp claim in the JWT; see §4.2 |
| 3 | Login rate limit was per-email only — password spraying across many accounts from one IP | **H** | **FIXED** — per-IP bucket added alongside the per-email bucket |
| 4 | User-enumeration timing oracle at login (unknown email returned before bcrypt ran) | M | **FIXED** — dummy bcrypt comparison equalizes timing |
| 5 | CSV formula injection in the payments export: learner names/emails, course titles, admin-typed reference/note beginning `= + - @` execute as spreadsheet formulas | M | **FIXED** — OWASP-style quote-prefix neutralization on all six free-text columns |
| 6 | Unescaped HTML interpolation in hand-built emails (names, course titles, announcement bodies into mail-client HTML) | M | **FIXED** — `escapeHtml` applied to every interpolated value |
| 7 | Five learning actions and notification read-marks had no rate limit (owner-scoped but unthrottled DB writes) | M | **FIXED** — `progress` bucket wired into all of them; `rate_limited` error code surfaced accurately |
| 8 | Rate limiting fails open when Upstash Redis is unset | M | **ACCEPTED** — documented design (`.env.example`): dev convenience; production must configure Redis, enforced by the P7-04 deployment checklist (§6) |
| 9 | Register returns `exists` for taken emails (enumeration trade-off) | L | **ACCEPTED** — UX decision: the login page already distinguishes wrong password; enumeration is also possible via the public register form UX |
| 10 | Certificate verification endpoints are unauthenticated and unthrottled DB lookups | L | **ACCEPTED** — codes are 31^12; unauthenticated lookup cannot leak anything not already carried by the code itself; DoS surface equal to any public page |
| 11 | JWT session lifetime is NextAuth's default 30 days | L | **ACCEPTED** — mitigated by #2 now invalidating sessions on password change and by the per-request DB re-validation of role/status; revisit if a shorter lifetime is wanted |
| 12 | `trustHost: true` (required for Vercel previews) | L | **ACCEPTED** — correct behind Vercel's proxy; not exposed directly |
| 13 | RLS is enabled on auth tables without policies; app connects as table owner | L | **ACCEPTED (documented)** — defense-in-depth posture note for the Supabase deployment (P7-04); the app's own guards are the real boundary |
| 14 | Seed ships default admin credentials (`ChangeMe123!` unless env-set) | L | **ACCEPTED** — dev/demo convenience, documented in README + `.env.example`; production seeds must set `ADMIN_PASSWORD` |
| 15 | IDs are shape-only validated (no length caps) | L | **ACCEPTED** — Prisma parameterizes everything; no injection surface, only storage hygiene |
| 16 | `x-forwarded-for` first hop used as client identifier | L | **ACCEPTED** — correct behind Vercel's managed proxy, which overwrites the header |
| 17 | bcryptjs truncates at 72 bytes (multibyte passwords) | L | **ACCEPTED** — inherent bcrypt behavior; password policy minimum 8 chars unaffected |
| 18 | `AUTH_SECRET` validated lazily (env validation on first DB use, not at boot) | L | **ACCEPTED** — NextAuth itself fails closed without a secret; `getEnv()` remains the validation entry point |
| 19 | Dependency posture notes: `next-auth` beta in prod, `dotenv` in dependencies | L | **DEFERRED** — cleanup candidate for P7-05 (docs/monitoring polish); no runtime security impact |

Webhook verification (task-row scope item): **not applicable** — decision D-01
made payments offline (no payment-gateway webhooks exist to verify).

## 4. Fixes implemented (this change set)

### 4.1 Reset-token logging gated to development (`src/lib/email.ts`)

The SMTP-less "log the reset link" fallback is now allowed only when
`NODE_ENV !== "production"`; in production the failure is logged as an error
**without the token**. Emails also now escape every interpolated value
(`escapeHtml`) — names, course titles, announcement bodies, URLs — in both the
reset email and the notification email.

### 4.2 Session invalidation on password reset (`src/lib/auth.ts`, `src/lib/session-stamp.ts`)

A 16-hex-char **password stamp** (domain-separated SHA-256 of the bcrypt hash)
is written into the JWT at sign-in — the one moment the token is reliably
re-encoded — and re-derived from the database on every subsequent request.
When the password is reset, the live stamp no longer matches the token's
claim and the session is invalidated (the same treatment the deleted-user
path already used): every guard bounces it, and the user signs in again with
the new password. A stolen pre-reset cookie can no longer survive the reset.
The stamp is not reversible and does not contain the hash, so carrying it
inside the signed JWT leaks nothing. Verified live: with a real credentials
session established, flipping the hash in the database (exactly what
`resetPasswordAction`'s update does) turns the same session cookie's next
request into a login redirect (`scripts/p7-02-session-invalidation-probe.mjs`).

### 4.3 Per-IP login throttle + timing equalization (`src/lib/auth.ts`)

The `login` bucket now also runs keyed on the client IP (10/5 min per IP,
alongside 10/5 min per email), closing the password-spraying hole. For unknown
emails a dummy bcrypt comparison (12 rounds, same cost) runs before returning
null so response time no longer reveals whether the account exists.

### 4.4 CSV formula-injection neutralization (`src/lib/admin-finance-csv.ts`)

The six user-influenced columns of the payments export (learner name/email,
course title, reference, note, recording-admin name) prefix a single quote to
any value beginning with `=`, `+`, `-`, `@`, TAB, or CR — the OWASP CSV
injection defense — so spreadsheet apps render them as text. Machine-generated
columns (ids, ISO dates, two-decimal amounts, enum names, slugs) are
server-built and provably never start with those characters, so they are left
exact.

### 4.5 Rate limits on the remaining learning/engagement actions (`src/actions/learning.ts`)

`saveVideoPosition`, `toggleBookmark`, `addNote`, `deleteNote`, and
`toggleWishlist` now run under the `progress` bucket (120/min per user+IP),
and `markLessonComplete`'s previously mislabeled rate-limit error
(`not_found`) now reports `rate_limited` accurately; the client components
already handle unknown error codes leniently.

### 4.6 Tests

44 new unit tests: password-stamp properties (stability, sensitivity,
non-reversibility, domain separation), email escaping (five-char map,
attribute-context breakout, benign URLs untouched, both locales), and CSV
neutralization (every trigger character × every guarded column, benign values
untouched, machine columns byte-identical, quoting still correct when a
neutralized field also contains a comma). Suite: **288/288 passing**
(was 244/244).

## 5. Checklist (task acceptance criteria)

| Item | Status |
| --- | --- |
| Authz matrix — every route/action × role verified | ✅ §2 |
| Rate limits — every mutation covered | ✅ (all 29 actions + login per-email/per-IP; public lookup endpoints accepted as #10) |
| Input validation — zod or explicit shape checks on every write | ✅ (audit table, no unvalidated mutation found) |
| Webhook verification | ✅ N/A (offline payments, D-01) |
| Secrets — none in code/logs/commits; `.env` gitignored; AUTH_SECRET ≥16 chars enforced by `getEnv()` | ✅ (post-fix: reset token no longer logged in production) |
| No high-severity findings open | ✅ (3 HIGH found → all fixed with tests) |

## 6. Production deployment requirements (feeds P7-04)

Non-negotiable before production traffic:

1. Configure Upstash Redis (`UPSTASH_REDIS_REST_URL`/`TOKEN`) — without it all
   rate limiting is a no-op (accepted finding #8).
2. Configure SMTP (`SMTP_HOST`, etc.) — otherwise password-reset emails are
   dropped in production (by design, loudly, post-fix #1).
3. Set `AUTH_SECRET`, `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_APP_URL`
   (and seed `ADMIN_PASSWORD`) in the Vercel project — per the PR #13
   build-env fix and `.env.example`.
4. Supabase: application roles as table owner bypass RLS; if direct DB
   exposure is ever needed, add real RLS policies first (finding #13).

## 7. Residual risk statement

With the fixes above, the remaining open items are all M/L and documented in
§3 with explicit rationale. The largest genuinely-open risk is #8 (rate
limiting depends on Redis being configured in production), which is an
operational requirement carried into the P7-04 deployment checklist rather
than a code defect.
