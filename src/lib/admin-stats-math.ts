/**
 * Pure computations for the admin overview (P6-01). No I/O — every input
 * comes from server-side database state, and the results are rendered
 * server-side. Grouping helpers bucket by UTC months so the trend is stable
 * regardless of the server timezone.
 */

/** Completion rate in percent (one decimal), or null when total is zero. */
export function completionRate(completed: number, total: number): number | null {
  if (total <= 0) return null;
  const rate = (completed / total) * 100;
  return Math.round(rate * 10) / 10;
}

/** Month bucket key "YYYY-MM" used to group dates into a monthly trend. */
export function monthKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

export interface TrendPoint {
  /** "YYYY-MM" bucket key, ascending. */
  key: string;
  count: number;
}

/** First day (00:00 UTC) of the month containing `date`. */
export function monthStartUTC(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

/** First day (00:00 UTC) of the month `months` back from `date` (>= 1). */
export function monthWindowStart(end: Date, months: number): Date {
  const windowSize = clampMonths(months);
  const target = end.getUTCFullYear() * 12 + end.getUTCMonth() - (windowSize - 1);
  return new Date(Date.UTC(Math.floor(target / 12), target % 12, 1));
}

function clampMonths(months: number): number {
  if (!Number.isFinite(months)) return 1;
  return Math.min(Math.max(Math.floor(months), 1), 24);
}

/**
 * Buckets the given dates into consecutive calendar months ending with the
 * month of `end` (inclusive), filling months without dates with zero. Dates
 * outside the window are ignored. `months` is clamped to 1–24.
 */
export function buildMonthlyTrend(dates: readonly Date[], months: number, end: Date): TrendPoint[] {
  const windowSize = clampMonths(months);
  const start = monthWindowStart(end, windowSize);

  const counts = new Map<string, number>();
  for (const date of dates) {
    if (date < start) continue;
    const key = monthKey(date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const points: TrendPoint[] = [];
  const cursor = new Date(start);
  for (let i = 0; i < windowSize; i += 1) {
    points.push({ key: monthKey(cursor), count: counts.get(monthKey(cursor)) ?? 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return points;
}

/** Time-of-day greeting bucket for the overview header. */
export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(hour: number): DayPart {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h < 5) return "night";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

/**
 * Initials for avatar-less users: "Ada Lovelace" → "AL", "مها" → "م",
 * "   " (whitespace noise) → "?".
 */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 1);
  return (parts[0]!.slice(0, 1) + parts[parts.length - 1]!.slice(0, 1)).toUpperCase();
}

// ---------------------------------------------------------------------------
// Trend chart geometry (server-rendered SVG, no client JavaScript)
// ---------------------------------------------------------------------------

export interface ChartGeometry {
  width: number;
  height: number;
  padX: number;
  padY: number;
}

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * Scales `values` into the chart box. y is inverted (larger = higher). The
 * top of the scale is at least 1 so empty charts do not divide by zero.
 */
export function scalePoints(values: readonly number[], geometry: ChartGeometry): ChartPoint[] {
  const { width, height, padX, padY } = geometry;
  const innerWidth = Math.max(width - padX * 2, 1);
  const innerHeight = Math.max(height - padY * 2, 1);
  const maxY = Math.max(1, ...values);
  const step = values.length > 1 ? innerWidth / (values.length - 1) : 0;

  return values.map((value, index) => ({
    x: padX + (values.length > 1 ? index * step : innerWidth / 2),
    y: padY + innerHeight - (value / maxY) * innerHeight,
  }));
}

/** Polyline path "M x,y L x,y …" for the chart stroke. */
export function buildLinePath(points: readonly ChartPoint[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
}

/** Area path: line closed down to `baseY`, for the soft fill under the line. */
export function buildAreaPath(points: readonly ChartPoint[], baseY: number): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  return `${line} L${last.x},${baseY} L${first.x},${baseY} Z`;
}
