# CodeLap

CodeLap is a bilingual (English / العربية) online learning platform that lets 15–35 year-old learners explore courses, learn at their own pace, take quizzes, and earn verifiable certificates. Built on Next.js 16 (App Router) with Supabase PostgreSQL and Auth.js v5.

## Test credentials (three roles)

`npm run db:seed` creates three demo users for testing — override any of them in `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, `INSTRUCTOR_EMAIL` / `INSTRUCTOR_PASSWORD`, `STUDENT_EMAIL` / `STUDENT_PASSWORD`) before seeding:

| Role       | Email                      | Password       | Notes                                                                                                                                                                         |
| ---------- | -------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin      | `admin@codelap.local`      | `ChangeMe123!` | Full admin dashboard at `/en/admin` (or `/ar/admin`) — users, enrollments & offline payments, courses, categories, review moderation, announcements                           |
| Instructor | `instructor@codelap.local` | `Teach789!`    | The role exists and can sign in; instructor tools (own-course editing, exam grading, session quizzes) are scheduled at the end of the project (tracker Phase 8, P8-01..P8-03) |
| Student    | `student@codelap.local`    | `Learn456!`    | Enrolled in the seeded courses, incl. the offline-purchased UI/UX course; has seeded reviews and notifications to explore                                                     |

## Tech stack

| Area          | Choice                                                   |
| ------------- | -------------------------------------------------------- |
| Framework     | Next.js 16 (App Router) · React 19 · TypeScript (strict) |
| Styling       | Tailwind CSS 4 · shadcn/ui                               |
| i18n          | next-intl (`en` / `ar`, RTL-aware)                       |
| Database      | PostgreSQL (Supabase) · Prisma 7 (driver adapters) · RLS |
| Auth          | Auth.js v5 (credentials + bcrypt, JWT sessions)          |
| Validation    | zod at every boundary · react-hook-form                  |
| Email         | nodemailer (SMTP)                                        |
| Rate limiting | Upstash Redis (optional; no-op when unconfigured)        |
| Tests         | Vitest + React Testing Library · Playwright (E2E)        |

Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Getting started

Prerequisites: Node.js >= 20.9 and a Supabase project (or any PostgreSQL instance).

```bash
npm ci

# Configure environment
cp .env.example .env
# Fill: DATABASE_URL, DIRECT_URL (Supabase), AUTH_SECRET (openssl rand -base64 32)

# Apply migrations, then seed the three demo users + demo catalog
npx prisma migrate deploy
npm run db:seed

npm run dev
```

Open http://localhost:3000 and sign in with any of the credentials above.

## Production deployment

Deploying to Vercel + Supabase (environment variables, Redis for rate limiting, SMTP, backups, rollback, and the 14-check production smoke test) is documented step by step in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The one-line acceptance test:

```bash
npm run smoke:prod -- https://your-production-url
```

## Scripts

| Command                            | Purpose                                                                          |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `npm run dev`                      | Development server                                                               |
| `npm run build` / `npm start`      | Production build / serve                                                         |
| `npm run typecheck`                | `tsc --noEmit`                                                                   |
| `npm run lint`                     | ESLint                                                                           |
| `npm test`                         | Vitest unit tests                                                                |
| `npm run db:seed`                  | Seed the demo users + demo catalog (idempotent)                                  |
| `npm run db:backup` / `db:restore` | Portable JSON logical backup / restore (works against Supabase or any Postgres)  |
| `npm run smoke:prod`               | Production smoke test — `npm run smoke:prod -- https://<url>` (14 public checks) |
| `npm run format`                   | Prettier                                                                         |

## Project documentation

All project documents live in [`docs/`](docs):

- [TASK_TRACKER.md](docs/TASK_TRACKER.md) — live task status (source of truth)
- [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) — phased delivery plan
- [DEPLOYMENT.md](docs/DEPLOYMENT.md) — production deployment runbook (P7-04)
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — system and security architecture
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — data model and integrity rules

## Contributing

Feature work lands via short-lived branches + pull requests (see the PR template). Documentation updates may go to `main` directly. CI runs typecheck, lint, and unit tests on every PR.
