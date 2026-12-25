# CodeLap — Architecture

## 1. System overview

CodeLap is a responsive web-based Learning Management System (APP_SPEC v1.0). It runs as a single Next.js application (App Router) hosting both the UI and the server layer, backed by Supabase PostgreSQL, with external services for email, video, and payments integrated progressively.

## 2. Technology stack (as committed)

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16.5.1 (App Router), React 19.3 | RSC-first; `src/proxy.ts` is the middleware |
| Language | TypeScript 6, strict mode | `tsc --noEmit` in CI |
| Styling | Tailwind CSS 4 + shadcn/ui (radix) + lucide-react | Centralized design system in `src/components/ui` |
| i18n | next-intl 4 (`en`, `ar`) | `[locale]` segment; messages in `messages/*.json` |
| Data | PostgreSQL (Supabase) + Prisma 7 (`prisma-client` generator → `src/generated/prisma`, pg driver adapter) | Migrations + RLS in `prisma/migrations` |
| Auth | Auth.js v5 (`next-auth@5.0.0-beta.32`) + `@auth/prisma-adapter`, bcryptjs | Credentials provider, JWT sessions |
| Validation | zod 4 at every boundary | react-hook-form + @hookform/resolvers on the client |
| Email | nodemailer (SMTP) | Provider decision D-02 |
| Rate limiting | Upstash Redis (`@upstash/*`) | No-op fallback when unconfigured (dev) |
| PDF / QR | `@react-pdf/renderer`, `qrcode` | Certificates (Phase 4) |
| Charts | recharts | Admin analytics (Phase 6) |
| Testing | Vitest + React Testing Library; Playwright (E2E) | Unit tests run in CI |
| Quality | ESLint 10, Prettier, Husky + lint-staged | Pre-commit formatting/linting |
| Deployment | Vercel + Supabase | Env-based configuration |

## 3. Module boundaries

Domains are kept separate (AI_INSTRUCTIONS §4); each owns its server actions and components, and communicates through explicit, typed interfaces:

1. Authentication · 2. Users & profiles · 3. Courses · 4. Categories · 5. Sections & lessons · 6. Enrollments · 7. Learning progress · 8. Quizzes & assessments · 9. Certificates · 10. Payments & subscriptions · 11. Reviews & ratings · 12. Notifications · 13. Administration

No single component, handler, or service may span multiple domains.

## 4. Folder structure

Established layout plus conventions for modules as they land:

```
src/
  app/
    [locale]/
      (public)/          # marketing, catalog, course details
        (auth)/          # login, register, forgot/reset password
      (student)/         # protected: dashboard, course player
      (admin)/           # protected: administration
    api/                 # route handlers (auth, webhooks) — outside the locale segment
  components/
    ui/                  # shadcn primitives (design system)
    layout/              # site chrome: header, footer, mobile nav
    <domain>/            # domain components (catalog, learn, admin, …)
  lib/                   # cross-cutting: auth, db, env, errors, logger, rate-limit, rbac
  actions/               # server actions per domain (auth, enrollment, …)
  config/                # nav and future app configuration
  i18n/                  # routing, navigation, request config
  generated/prisma/      # generated client (never edited by hand)
prisma/                  # schema.prisma, migrations/, seed.ts
messages/                # en.json, ar.json
tests/                   # vitest setup
docs/                    # project documentation set
```

## 5. Request and data flow

- **RSC-first**: pages are server components; interactivity is isolated in small client components.
- **Mutations** run through Server Actions (zod-validated); REST route handlers are reserved for external callers (auth endpoints, payment webhooks).
- **Errors** are typed through `src/lib/errors.ts` and logged via `src/lib/logger.ts`; no silent failure paths.
- **Authorization** is enforced in every server action and layout guard (RBAC via `src/lib/rbac.ts`); hiding UI is UX only, never security.
- **Database** access goes through the shared Prisma client (`src/lib/db.ts`); critical operations (payments, subscription changes) use transactions.

## 6. Authentication architecture

- Credentials sign-in (email + password) with bcrypt hashing; JWT session strategy (required with credentials + adapter); Auth.js adapter persists Account/Session records.
- Role and status claims travel in the JWT and are re-validated server-side on privileged operations.
- Guards: `requireAuth` / `requireRole` for layouts and actions; suspended users are rejected.
- Password reset: tokens are hashed (sha256) before storage in `verification_tokens`, single-use, with expiry; delivered by email link.

## 7. i18n architecture

All user-facing routes live under `/[locale]` (`en`, `ar`). `src/proxy.ts` (next-intl middleware) handles negotiation and redirects; its matcher excludes `/api`, static assets, and Next internals. Translation catalogs in `messages/{en,ar}.json`; UI copy never hard-coded.

## 8. Security model

- Secrets only through environment variables validated in `src/lib/env.ts`; nothing sensitive reaches the client bundle.
- Supabase RLS is a defense-in-depth layer; application-level authorization remains authoritative.
- Rate limiting on authentication and other sensitive actions (Upstash; disabled no-op when unconfigured).
- Input validation with zod at every boundary (forms, actions, API).
- When payments are integrated: webhook signature verification before any access grant (Phase 5).

## 9. Environments and deployment

- **Local**: `.env` — `DATABASE_URL` / `DIRECT_URL` (Supabase), `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`, SMTP vars (D-02), admin seed credentials.
- **CI** (GitHub Actions): `npm ci` → `prisma generate` → typecheck → lint → unit tests, on every PR.
- **Production**: Vercel + Supabase; email, video (D-03), and payments (D-01) as external services.
