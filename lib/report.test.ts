import { describe, expect, it } from "vitest";
import { barPath, niceScale } from "./chart";
import { listMonths, monthsBetween, parsePeriod, presets } from "./report-rules";

const NOW = { year: 2026, month: 12 };

describe("report period", () => {
  it("defaults to the six months ending now", () => {
    expect(parsePeriod(undefined, undefined, NOW)).toEqual({
      from: { year: 2026, month: 7 },
      to: NOW,
    });
  });

  it("swaps reversed bounds and caps the length", () => {
    expect(parsePeriod("2026-10", "2026-03", NOW)).toEqual({
      from: { year: 2026, month: 3 },
      to: { year: 2026, month: 10 },
    });
    const long = parsePeriod("2020-01", "2026-12", NOW);
    expect(long.from).toEqual({ year: 2025, month: 1 });
    expect(monthsBetween(long.from, long.to)).toBe(24);
  });

  it("lists months across a year boundary", () => {
    expect(
      listMonths({ year: 2025, month: 11 }, { year: 2026, month: 2 }).map((m) => m.month),
    ).toEqual([11, 12, 1, 2]);
  });

  it("offers quick ranges", () => {
    expect(presets(NOW).map((p) => p.dari)).toEqual(["2026-10", "2026-07", "2026-01", "2026-01"]);
  });
});

describe("chart helpers", () => {
  it("rounds the axis up to a tidy step", () => {
    expect(niceScale(21_900_000)).toEqual({ max: 30_000_000, step: 10_000_000 });
    expect(niceScale(800)).toEqual({ max: 800, step: 200 });
    expect(niceScale(0)).toEqual({ max: 1, step: 1 });
  });

  it("draws nothing for a zero bar", () => {
    expect(barPath(0, 10, 20, 0)).toBe("");
    expect(barPath(0, 10, 20, 50)).toMatch(/^M0,60V14/);
  });
});
