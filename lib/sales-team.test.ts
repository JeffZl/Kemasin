import { describe, expect, it } from "vitest";
import {
  achievement,
  monthDates,
  monthInstants,
  monthLabel,
  parseMonth,
  rankTeam,
  shiftMonth,
} from "./sales-team-rules";
import { targetsSchema } from "./validators/sales-target";

const NOW = { year: 2026, month: 12 };

describe("months", () => {
  it("reads the month from the URL or falls back", () => {
    expect(parseMonth("2026-03", NOW)).toEqual({ year: 2026, month: 3 });
    expect(parseMonth("2026-13", NOW)).toEqual(NOW);
    expect(parseMonth(undefined, NOW)).toEqual(NOW);
  });

  it("steps across years", () => {
    expect(shiftMonth(NOW, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(NOW, -5)).toEqual({ year: 2026, month: 7 });
  });

  it("gives date bounds and WIB instants", () => {
    const d = monthDates(NOW);
    expect([d.start.toISOString(), d.end.toISOString()]).toEqual([
      "2026-12-01T00:00:00.000Z",
      "2027-01-01T00:00:00.000Z",
    ]);
    expect(monthInstants(NOW).start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(monthLabel(NOW)).toBe("Desember 2026");
  });
});

describe("ranking", () => {
  it("computes the share of target", () => {
    expect(achievement("12500000", "25000000")).toBe(50);
    expect(achievement("1", "3")).toBe(33.3);
    expect(achievement("500", "0")).toBeNull();
  });

  it("ranks by achievement, then sales; no target goes last; ties share a rank", () => {
    const ranked = rankTeam([
      { id: "a", sales: "10", target: "20" },
      { id: "b", sales: "30", target: "0" },
      { id: "c", sales: "15", target: "10" },
      { id: "d", sales: "20", target: "40" },
    ]);
    expect(ranked.map((r) => [r.id, r.rank])).toEqual([
      ["c", 1],
      ["d", 2],
      ["a", 3],
      ["b", 4],
    ]);
    const tied = rankTeam([
      { id: "x", sales: "10", target: "20" },
      { id: "y", sales: "10", target: "20" },
      { id: "z", sales: "1", target: "20" },
    ]);
    expect(tied.map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});

describe("target form", () => {
  it("reads empty as no target and needs whole rupiah", () => {
    const sid = "0190a000-0000-7000-8000-00000000000a";
    const parsed = targetsSchema.parse({
      month: "2026-12",
      targets: JSON.stringify([
        { salesId: sid, amount: "" },
        { salesId: sid, amount: "1000" },
      ]),
    });
    expect(parsed.targets.map((t) => t.amount)).toEqual([null, "1000"]);
    expect(
      targetsSchema.safeParse({
        month: "2026-12",
        targets: JSON.stringify([{ salesId: sid, amount: "10.5" }]),
      }).success,
    ).toBe(false);
  });
});
