# CodeLap

CodeLap is a bilingual (English / العربية) online learning platform that lets 15–35 year-old learners explore courses, learn at their own pace, take quizzes, and earn verifiable certificates. Built on Next.js 16 (App Router) with Supabase PostgreSQL and Auth.js v5.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) · React 19 · TypeScript (strict) |
| Styling | Tailwind CSS 4 · shadcn/ui |
| i18n | next-intl (`en` / `ar`, RTL-aware) |
| Database | PostgreSQL (Supabase) · Prisma 7 (driver adapters) · RLS |
| Auth | Auth.js v5 (credentials + bcrypt, JWT sessions) |
| Validation | zod at every boundary · react-hook-form |
| Email | nodemailer (SMTP) |
| Rate limiting | Upstash Redis (optional; no-op when unconfigured) |
| Tests | Vitest + React Testing Library · Playwright (E2E) |

Full details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Getting started

Prerequisites: Node.js >= 20.9 and a Supabase project (or any PostgreSQL instance).

```bash
npm ci

# Configure environment
cp .env.example .env
# Fill: DATABASE_URL, DIRECT_URL (Supabase), AUTH_SECRET (openssl rand -base64 32)

# Apply migrations, then seed the admin + demo student
npx prisma migrate deploy
npm run db:seed

npm run dev
```

Open http://localhost:3000. Default seed credentials (from `.env`):

- Admin: `admin@codelap.local` / `ChangeMe123!`
- Student: `student@codelap.local` / `Learn456!`

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run db:seed` | Seed admin + demo student (idempotent) |
| `npm run format` | Prettier |

## Project documentation

All project documents live in [`docs/`](docs):

- [TASK_TRACKER.md](docs/TASK_TRACKER.md) — live task status (source of truth)
- [DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) — phased delivery plan
- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — system and security architecture
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — data model and integrity rules

## Contributing

Feature work lands via short-lived branches + pull requests (see the PR template). Documentation updates may go to `main` directly. CI runs typecheck, lint, and unit tests on every PR.
