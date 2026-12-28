# CodeLap — Database Schema

PostgreSQL (Supabase) with Prisma 7. Reference: APP_SPEC §18.3 (core entities) and AI_INSTRUCTIONS §5 (integrity rules).

## 1. Implemented models (Phase 1)

### users
`id` cuid PK · `name` · `email` unique · `emailVerified` datetime? · `passwordHash` string? (null only for OAuth-only accounts) · `role` enum STUDENT | INSTRUCTOR | ADMIN (default STUDENT) · `status` enum ACTIVE | SUSPENDED · timestamps. Indexed on `role`, `status`.

### user_profiles
1:1 with users (cascade delete): `image?`, `bio?`, `learningInterests string[]`, `preferredLocale` enum en | ar.

### accounts / sessions / verification_tokens
Auth.js adapter tables (OAuth accounts, server-side sessions, reset/verification tokens).

Migrations applied: `20261208133545_init_auth`, `20261208151721_enable_rls` (row-level security enabled on user tables).

## 2. Planned models (MVP)

### Catalog domain (Phase 2)
- **categories** — id, name, slug unique, description?, isFeatured, orderIndex.
- **courses** — title, shortDescription, description, thumbnail?, categoryId FK → categories, instructor name + bio (single-instructor MVP), level enum BEGINNER | INTERMEDIATE | ADVANCED, estimatedMinutes, language, pricing model enum FREE | PREMIUM | SUBSCRIPTION + price/currency, publication status enum DRAFT | PUBLISHED | ARCHIVED, ratingAverage/ratingCount (denormalized, recomputed on review change), timestamps.
- **course_sections** — courseId FK (cascade), title, orderIndex; unique(courseId, orderIndex).
- **lessons** — sectionId FK (cascade), type enum VIDEO | TEXT | RESOURCE | EXTERNAL | QUIZ, title, content/video refs, durationMinutes?, orderIndex, isMandatory, isPreview; unique(sectionId, orderIndex). A lesson always belongs to a valid section (enforced by FK).
- **lesson_resources** — lessonId FK, title, url, kind (download/link).

### Enrollment & progress (Phases 2–3)
- **enrollments** — userId FK, courseId FK, status (ACTIVE | COMPLETED), enrolledAt, completedAt?; **unique(userId, courseId)** — one student, one enrollment per course.
- **lesson_progress** — enrollmentId FK, lessonId FK, completedAt?, videoPositionSeconds; unique(enrollmentId, lessonId) — always tied to the owning student through the enrollment.

### Assessments (Phase 4)
- **quizzes** — courseId (and/or lessonId), title, description?, passingScore, timeLimitMinutes?, attemptsAllowed?, randomize.
- **questions** — quizId FK, type enum MULTIPLE_CHOICE | TRUE_FALSE | MULTI_SELECT | SHORT_ANSWER, prompt, options (JSON), correctAnswer(s), explanation?.
- **quiz_attempts** — quizId, userId, attemptNumber, score, passed, answers (JSON), startedAt, submittedAt.

### Certificates (Phase 4)
- **certificates** — userId FK, courseId FK, **verificationId unique** (public verification code), issuedAt, revokedAt?. Issued only after completion rules pass.

### Monetization (Phase 5)
- **subscription_plans** (implemented) — interval enum MONTHLY | ANNUAL, price, currency, active.
- **payments** (implemented — decision D-01: payments collected offline, recorded by admins) — enrollmentId FK **unique** (one payment per enrollment), amount Decimal(10,2), currency (USD in the MVP), method enum BANK_TRANSFER | CASH | CARD | OTHER, reference?, note?, status enum PAID | REFUNDED, paidAt, refundedAt?, recordedById? FK (the recording admin — audit trail, ON DELETE SET NULL). Refunds keep the row and flip the status; deleting an enrollment cascades its payment.
- **subscriptions** (deferred post-MVP with D-01) — userId FK, planId FK, status enum ACTIVE | CANCELED | PAST_DUE | EXPIRED, currentPeriodEnd, providerRef?.

### Engagement (Phases 2–6)
- **reviews** (implemented — P6-05, PR #18) — userId + courseId **unique together** (one review per learner per course), rating 1–5 (validated server-side), comment, status enum PENDING | APPROVED | REJECTED (submission requires a live enrollment — decision D-05; editing an APPROVED review resets it to PENDING for re-moderation), moderatedById? FK (the deciding admin — audit trail, ON DELETE SET NULL) + moderatedAt?; helpfulCount denormalized and maintained transactionally with **review_votes** (unique(userId, reviewId) — one vote per user per review, toggled off on repeat). The course ratingAverage/ratingCount are recomputed from the APPROVED set inside the same transaction as every write that can change it.
- **notifications** (implemented — P6-05, PR #18) — userId FK (cascade), type enum ENROLLMENT_CONFIRMED | COURSE_COMPLETED | CERTIFICATE_ISSUED | NEW_COURSE_PUBLISHED | PLATFORM_ANNOUNCEMENT, params JSON (locale-neutral: courseTitle/courseSlug, certificateVerificationId, or announcement title/body) rendered in the *viewer's* locale at read time (lib/notification-copy.ts); readAt?; rows are user-private; events are emitted best-effort (a failure never breaks the triggering flow), with optional email delivery honoring the per-user **notification_preferences** (emailEnabled, announcementsEnabled — defaults true).
- **bookmarks** — userId + lessonId unique; timestamp note optional.
- **learning_notes** — userId + lessonId, videoTimestampSeconds?, body, timestamps.

## 3. Mandatory integrity rules

From AI_INSTRUCTIONS §5 — these are non-negotiable:

1. One enrollment per student per course (unique constraint + server check).
2. Lessons always belong to a valid course section (FK).
3. Courses belong to a valid category when assigned (FK).
4. Certificate verification identifiers are unique.
5. Payment records are traceable (provider reference stored).
6. Subscription status validated server-side, never from the client.
7. Lesson progress always tied to the correct student and lesson.
8. Payment fulfillment and subscription changes run inside database transactions.
9. Passwords stored only as bcrypt hashes; plaintext never persisted or logged.
10. All models carry `createdAt` / `updatedAt`, FKs with referential integrity, and indexes on hot query paths.

## 4. Entity relationships (current + planned)

```mermaid
erDiagram
  users ||--o| user_profiles : has
  users ||--o{ accounts : oauth
  users ||--o{ sessions : sessions
  categories ||--o{ courses : groups
  courses ||--o{ course_sections : contains
  course_sections ||--o{ lessons : contains
  lessons ||--o{ lesson_resources : has
  users ||--o{ enrollments : makes
  courses ||--o{ enrollments : opened_by
  enrollments ||--o{ lesson_progress : tracks
  lessons ||--o{ lesson_progress : completed
  lessons ||--o{ quizzes : assessed_by
  quizzes ||--o{ questions : has
  users ||--o{ quiz_attempts : takes
  users ||--o{ certificates : earns
  courses ||--o{ certificates : issued_for
  users ||--o{ subscriptions : holds
  subscription_plans ||--o{ subscriptions : defines
  enrollments ||--o| payments : paid_via
  users ||--o{ payments : records
  users ||--o{ reviews : writes
  courses ||--o{ reviews : receives
  users ||--o{ notifications : receives
  users ||--o{ bookmarks : saves
  lessons ||--o{ bookmarks : of
  users ||--o{ learning_notes : writes
  lessons ||--o{ learning_notes : on
```

## 5. Migration policy

- One migration per logical model group (`prisma migrate dev`); applied migrations are never edited.
- RLS policies live in dedicated migrations, kept in sync with schema changes.
- Seed data (`prisma/seed.ts`) stays idempotent; `npm run db:seed` refreshes demo content without duplicates.
- Future-phase entities (instructor profiles, assignments, submissions, discussions, AI conversations, learning paths, coupons, payouts) are documented in APP_SPEC §18.3 but not modeled until their phase opens.
