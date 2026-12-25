# CodeLap — Development Roadmap

Reference: APP_SPEC §20 (delivery phases) and §21 (MVP acceptance criteria). Live task-level status is maintained in `TASK_TRACKER.md`.

**Current position (2026-12-26):** Phase 1 — Foundation, in progress. Foundation, i18n, public layout, homepage, and auth-side DB models are done; full authentication is the active work stream.

## Delivery phases

### Phase 1 — Foundation (IN_PROGRESS)
Goal: runnable skeleton — tooling, i18n (en/ar), design system, public pages, database auth models, complete authentication with RBAC, seed data, CI.
Exit criteria: users can register, log in, and manage accounts; every protected operation is guarded server-side; CI runs typecheck/lint/tests on every PR.

### Phase 2 — Course Discovery
Goal: course-domain data models, catalog with search/filter/sort, course details, enrollment.
Exit criteria: guests browse and search published courses; students enroll in free courses; duplicate enrollments impossible.

### Phase 3 — Learning Management
Goal: student dashboard, course player (video + text), progress tracking, bookmarks and notes.
Exit criteria: authorized students access lessons only when entitled; progress persists and resumes across devices.

### Phase 4 — Assessments & Certificates
Goal: quiz engine (4 question types), completion rules, certificate generation with verification.
Exit criteria: quizzes scored with attempt limits; certificates issued only after completion rules pass; unique verifiable IDs.

### Phase 5 — Monetization
Goal: subscription plans, premium purchases, payment integration, billing history.
Exit criteria: paid access granted exclusively after webhook-confirmed payment; DB transactions protect fulfillment; plans/prices defined server-side. Requires decision D-01 (payment provider).

### Phase 6 — Administration
Goal: admin dashboard — user, course, category management, financial reporting, analytics.
Exit criteria: admins manage the platform through ADMIN-only, server-enforced interfaces.

### Phase 7 — Launch Preparation
Goal: E2E test coverage, security review, performance/SEO, production deployment, monitoring, final documentation.
Exit criteria: MVP acceptance criteria (APP_SPEC §21) verified in production.

### Phase 8 — Future Expansion (DEFERRED)
Multi-instructor marketplace, instructor dashboards, AI tutor, personalized recommendations, learning paths, gamification, mobile apps. Explicitly out of scope until the MVP is stable and validated (AI_INSTRUCTIONS §13).

## Working agreements

- **Specification first.** APP_SPEC is the single source of truth. Ambiguity is escalated as a decision item — never assumed.
- **One module at a time.** Each feature is analyzed, planned, implemented, validated, and documented before the next.
- **Git flow.** Documentation updates go to `main` directly; feature code lands via short-lived branches and pull requests.
- **Definition of done** per AI_INSTRUCTIONS §16: requirements met, acceptance criteria pass, permissions enforced, data persisted, errors handled, responsive, typecheck + tests pass, docs updated. No placeholder implementations marked done.
- **TASK_TRACKER.md** is updated with every change and is the machine-readable status record; the owner mirrors it into Airtable for the board view.

## MVP acceptance criteria (APP_SPEC §21, as provided)

1. Users can register, log in, and manage their accounts.
2. Visitors can browse and search published courses.
3. Students can enroll in free courses.
4. Students can purchase or subscribe to eligible paid content.
5. Authorized students can access course lessons.
6. The system tracks lesson progress and completion — *the provided spec copy is truncated mid-criterion; the remaining criteria must be confirmed by the owner (decision D-04) before Phase 7 sign-off.*
