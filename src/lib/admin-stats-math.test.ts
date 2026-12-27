import { describe, expect, it } from "vitest";

import {
  buildAreaPath,
  buildLinePath,
  buildMonthlyTrend,
  completionRate,
  dayPart,
  initials,
  monthKey,
  monthStartUTC,
  monthWindowStart,
  scalePoints,
  type ChartGeometry,
} from "@/lib/admin-stats-math";

describe("completionRate", () => {
  it("computes a percent with one decimal", () => {
    expect(completionRate(1, 3)).toBe(33.3);
    expect(completionRate(2, 4)).toBe(50);
    expect(completionRate(4, 4)).toBe(100);
  });

  it("returns null when there is nothing to measure", () => {
    expect(completionRate(0, 0)).toBeNull();
    expect(completionRate(3, 0)).toBeNull();
  });

  it("handles negative totals defensively", () => {
    expect(completionRate(1, -2)).toBeNull();
  });
});

describe("monthKey / monthStartUTC / monthWindowStart", () => {
  it("formats a YYYY-MM key and zero-pads the month", () => {
    expect(monthKey(new Date(Date.UTC(2026, 0, 17)))).toBe("2026-01");
    expect(monthKey(new Date(Date.UTC(2026, 10, 3)))).toBe("2026-11");
  });

  it("returns the first day of the month at 00:00 UTC", () => {
    expect(monthStartUTC(new Date(Date.UTC(2026, 4, 23, 18, 5)))).toEqual(
      new Date(Date.UTC(2026, 4, 1)),
    );
  });

  it("returns the window start month, crossing years backwards", () => {
    const end = new Date(Date.UTC(2026, 1, 15)); // 2026-02
    expect(monthWindowStart(end, 6)).toEqual(new Date(Date.UTC(2025, 8, 1))); // 2025-09
    expect(monthWindowStart(end, 1)).toEqual(new Date(Date.UTC(2026, 1, 1)));
  });

  it("clamps the window size to 1–24 months", () => {
    const end = new Date(Date.UTC(2026, 1, 15));
    expect(monthWindowStart(end, 0)).toEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(monthWindowStart(end, -5)).toEqual(new Date(Date.UTC(2026, 1, 1)));
    expect(monthWindowStart(end, 30)).toEqual(new Date(Date.UTC(2024, 2, 1))); // 24 back
  });
});

describe("buildMonthlyTrend", () => {
  const end = new Date(Date.UTC(2026, 4, 10)); // 2026-05

  it("buckets dates per calendar month and fills zero months", () => {
    const dates = [
      new Date(Date.UTC(2026, 4, 2)),
      new Date(Date.UTC(2026, 4, 21)),
      new Date(Date.UTC(2026, 3, 8)),
    ];
    const trend = buildMonthlyTrend(dates, 4, end);
    expect(trend).toEqual([
      { key: "2026-02", count: 0 },
      { key: "2026-03", count: 0 },
      { key: "2026-04", count: 1 },
      { key: "2026-05", count: 2 },
    ]);
  });

  it("ignores dates outside the window", () => {
    const dates = [new Date(Date.UTC(2026, 0, 5)), new Date(Date.UTC(2026, 4, 2))];
    const trend = buildMonthlyTrend(dates, 2, end);
    expect(trend).toEqual([
      { key: "2026-04", count: 0 },
      { key: "2026-05", count: 1 },
    ]);
  });

  it("returns an all-zero series for empty input", () => {
    const trend = buildMonthlyTrend([], 6, end);
    expect(trend).toHaveLength(6);
    expect(trend.every((p) => p.count === 0)).toBe(true);
    expect(trend[0]!.key).toBe("2025-12");
    expect(trend[5]!.key).toBe("2026-05");
  });

  it("crosses a year boundary in the window keys", () => {
    const trend = buildMonthlyTrend([new Date(Date.UTC(2025, 11, 3))], 13, end);
    expect(trend).toHaveLength(13);
    expect(trend[0]!.key).toBe("2025-05");
    expect(trend[7]!.key).toBe("2025-12");
    expect(trend[7]!.count).toBe(1);
    expect(trend[12]!.key).toBe("2026-05");
  });
});

describe("dayPart", () => {
  it("maps hours to greeting buckets with wrap-around", () => {
    expect(dayPart(0)).toBe("night");
    expect(dayPart(4)).toBe("night");
    expect(dayPart(5)).toBe("morning");
    expect(dayPart(11)).toBe("morning");
    expect(dayPart(12)).toBe("afternoon");
    expect(dayPart(17)).toBe("afternoon");
    expect(dayPart(18)).toBe("evening");
    expect(dayPart(23)).toBe("evening");
    expect(dayPart(-1)).toBe("evening"); // -1 wraps to 23h
    expect(dayPart(24)).toBe("night"); // 24 wraps to 0h
  });
});

describe("initials", () => {
  it("uses the first letters of the first and last words", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("Ahmed Ashraf")).toBe("AA");
  });

  it("uses the first character for single names, including Arabic", () => {
    expect(initials("مها")).toBe("م");
    expect(initials("Plato")).toBe("P");
  });

  it("collapses whitespace noise", () => {
    expect(initials("   ")).toBe("?");
    expect(initials("  Cher  ")).toBe("C");
  });
});

describe("chart geometry", () => {
  const geometry: ChartGeometry = { width: 200, height: 100, padX: 20, padY: 10 };

  it("scales points monotonically left to right and inverts the y axis", () => {
    const pts = scalePoints([0, 5, 10], geometry);
    expect(pts[0]!.x).toBe(20);
    expect(pts[2]!.x).toBe(180);
    expect(pts.map((p) => p.x)).toEqual([...pts.map((p) => p.x)].sort((a, b) => a - b));
    expect(pts[0]!.y).toBeGreaterThan(pts[2]!.y);
  });

  it("never divides by zero: all-equal values stay inside the box", () => {
    const pts = scalePoints([0, 0, 0], geometry);
    expect(pts.every((p) => Number.isFinite(p.y))).toBe(true);
    expect(pts[1]!.y).toBeLessThanOrEqual(geometry.height - geometry.padY + 1e-9);
  });

  it("centers a single value", () => {
    const [pt] = scalePoints([4], geometry);
    expect(pt!.x).toBe(100); // padX + innerWidth/2 = 20 + 80
  });

  it("builds an M-then-L polyline path", () => {
    expect(
      buildLinePath([
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ]),
    ).toBe("M1,2 L3,4");
  });

  it("builds a closed area path down to the baseline", () => {
    const path = buildAreaPath(
      [
        { x: 1, y: 2 },
        { x: 3, y: 4 },
      ],
      50,
    );
    expect(path).toBe("M1,2 L3,4 L3,50 L1,50 Z");
  });

  it("returns an empty area path for no points", () => {
    expect(buildAreaPath([], 50)).toBe("");
  });
});
