import {
  buildAreaPath,
  buildLinePath,
  scalePoints,
  type ChartGeometry,
  type TrendPoint,
} from "@/lib/admin-stats-math";

const GEOMETRY: ChartGeometry = { width: 560, height: 200, padX: 28, padY: 20 };

interface TrendChartProps {
  points: TrendPoint[];
  /** Locale-aware month label for a "YYYY-MM" bucket key. */
  labelFor: (key: string) => string;
  /** Accessible summary, e.g. "Enrollment activity over the last 6 months". */
  ariaLabel: string;
  testid: string;
}

/**
 * Monthly trend chart rendered as plain server-side SVG (P6-01) — no chart
 * library, no client JavaScript. The area under the line is soft primary, the
 * line itself solid primary, with horizontal gridlines at 0/half/max and
 * per-month labels under the axis. Coordinates are LTR by design; month labels
 * are localized by the caller.
 */
export function TrendChart({ points, labelFor, ariaLabel, testid }: TrendChartProps) {
  const values = points.map((point) => point.count);
  const scaled = scalePoints(values, GEOMETRY);
  const { width, height, padY } = GEOMETRY;
  const baseY = height - padY;
  const linePath = buildLinePath(scaled);
  const areaPath = buildAreaPath(scaled, baseY);
  const maxValue = Math.max(1, ...values);
  const midValue = Math.round(maxValue / 2);
  const halfY = padY + (baseY - padY) / 2;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      data-testid={testid}
      className="h-auto w-full"
      preserveAspectRatio="xMidYMid meet"
    >
      {/* Gridlines with value ticks: max / half / zero */}
      {[maxValue, midValue, 0].map((tick, index) => (
        <g key={tick}>
          <line
            x1={GEOMETRY.padX}
            x2={width - GEOMETRY.padX / 2}
            y1={index === 0 ? padY : index === 1 ? halfY : baseY}
            y2={index === 0 ? padY : index === 1 ? halfY : baseY}
            stroke="currentColor"
            strokeOpacity={index === 2 ? 0.35 : 0.18}
            strokeDasharray={index === 2 ? undefined : "4 4"}
            className="text-muted-foreground"
          />
          <text
            x={4}
            y={(index === 0 ? padY : index === 1 ? halfY : baseY) + 4}
            fontSize={11}
            className="text-muted-foreground"
            fill="currentColor"
          >
            {tick}
          </text>
        </g>
      ))}

      <path d={areaPath} fill="currentColor" className="text-primary/10" />
      <path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary"
        data-testid={`${testid}-line`}
      />
      {scaled.map((point, index) => (
        <circle
          key={points[index]!.key}
          cx={point.x}
          cy={point.y}
          r={3.5}
          className="text-primary fill-background stroke-primary"
          strokeWidth={2}
        />
      ))}

      {/* Month labels */}
      {points.map((point, index) => (
        <text
          key={`label-${point.key}`}
          x={scaled[index]!.x}
          y={height - 4}
          fontSize={11}
          textAnchor="middle"
          className="text-muted-foreground"
          fill="currentColor"
        >
          {labelFor(point.key)}
        </text>
      ))}
    </svg>
  );
}
