# Changelog

Notable changes to CodeLap, newest first. Task-level detail and per-PR
histories live in `docs/TASK_TRACKER.md`.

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
