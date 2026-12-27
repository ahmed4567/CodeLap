import { initials } from "@/lib/admin-stats-math";
import type { AdminRecentEnrollment } from "@/lib/admin-stats";

interface RecentEnrollmentsProps {
  enrollments: AdminRecentEnrollment[];
  emptyLabel: string;
  /** Locale-aware date formatter, e.g. "Dec 27, 2026". */
  formatEnrolledAt: (date: Date) => string;
}

/**
 * Newest enrollments list (P6-01 overview): initials avatar, learner name +
 * email, course title and enrollment date — the admin counterpart of the
 * reference's recent-activity card. `unicode-bidi: plaintext` keeps Latin
 * names/emails truncating correctly inside RTL layouts.
 */
export function RecentEnrollmentsList({
  enrollments,
  emptyLabel,
  formatEnrolledAt,
}: RecentEnrollmentsProps) {
  if (enrollments.length === 0) {
    return (
      <p
        className="text-muted-foreground py-8 text-center text-sm"
        data-testid="admin-recent-enrollments-empty"
      >
        {emptyLabel}
      </p>
    );
  }

  return (
    <ul className="divide-y" data-testid="admin-recent-enrollments">
      {enrollments.map((enrollment) => (
        <li key={enrollment.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span
            aria-hidden
            className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
          >
            {initials(enrollment.userName)}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="truncate text-sm font-medium [unicode-bidi:plaintext]"
              data-testid="admin-recent-enrollment-name"
            >
              {enrollment.userName}
            </p>
            <p className="text-muted-foreground truncate text-xs [unicode-bidi:plaintext]">
              {enrollment.userEmail}
            </p>
          </div>
          <div className="hidden min-w-0 sm:block">
            <p className="max-w-44 truncate text-sm [unicode-bidi:plaintext]">
              {enrollment.courseTitle}
            </p>
            <p className="text-muted-foreground text-xs tabular-nums">
              {formatEnrolledAt(enrollment.enrolledAt)}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
