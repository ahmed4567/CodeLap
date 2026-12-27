import { BookOpen } from "lucide-react";

import type { AdminTopCourse } from "@/lib/admin-stats";

interface TopCoursesProps {
  courses: AdminTopCourse[];
  emptyLabel: string;
  countLabel: string;
}

/**
 * "Top courses by enrollments" list (P6-01 overview), mirroring the
 * reference's Top-courses card: icon tile, course title, count badge — the
 * leading course highlighted. `unicode-bidi: plaintext` keeps Latin titles
 * truncating with a trailing ellipsis inside RTL layouts.
 */
export function TopCoursesList({ courses, emptyLabel, countLabel }: TopCoursesProps) {
  if (courses.length === 0) {
    return (
      <p
        className="text-muted-foreground py-8 text-center text-sm"
        data-testid="admin-top-courses-empty"
      >
        {emptyLabel}
      </p>
    );
  }

  return (
    <ul className="divide-y" data-testid="admin-top-courses">
      {courses.map((course, index) => (
        <li key={course.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
          <span
            aria-hidden
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
              index === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            <BookOpen className="size-4" />
          </span>
          <p className="min-w-0 flex-1 truncate text-sm font-medium [unicode-bidi:plaintext]">
            {course.title}
          </p>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${
              index === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
            data-testid={`admin-top-course-count-${index}`}
          >
            {countLabel}: {course.enrollmentCount}
          </span>
        </li>
      ))}
    </ul>
  );
}
