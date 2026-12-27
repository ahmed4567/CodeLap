import type { LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";

export interface StatFootnote {
  label: string;
  value: string;
}

interface StatCardProps {
  label: string;
  value: string;
  Icon: LucideIcon;
  footnotes: StatFootnote[];
  testid: string;
}

/**
 * Overview stat card (P6-01): icon square, label, big number, and a footer
 * row of sub-stats, matching the admin dashboard reference. Server-rendered
 * presentational component — no client JavaScript.
 */
export function StatCard({ label, value, Icon, footnotes, testid }: StatCardProps) {
  return (
    <Card size="sm" data-testid={testid} className="gap-0">
      <CardContent className="flex h-full flex-col gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-xl"
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-muted-foreground text-xs font-medium">{label}</p>
            <p className="text-2xl font-bold tabular-nums" data-testid={`${testid}-value`}>
              <bdi>{value}</bdi>
            </p>
          </div>
        </div>
        {footnotes.length > 0 ? (
          <ul
            className="border-muted-foreground/20 mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 text-xs"
            data-testid={`${testid}-footnotes`}
          >
            {footnotes.map((footnote) => (
              <li key={footnote.label} className="flex items-center gap-1">
                <span className="text-muted-foreground">{footnote.label}</span>
                <span className="text-primary font-semibold tabular-nums">
                  <bdi>{footnote.value}</bdi>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
