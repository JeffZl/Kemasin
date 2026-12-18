import { describe, expect, it } from "vitest";
import { daysLate, greeting } from "./dashboard-rules";

describe("dashboard rules", () => {
  it("greets by the hour in WIB", () => {
    expect(greeting(new Date("2026-12-18T00:30:00Z"))).toBe("Selamat pagi"); // 07:30 WIB
    expect(greeting(new Date("2026-12-18T05:00:00Z"))).toBe("Selamat siang"); // 12:00
    expect(greeting(new Date("2026-12-18T09:00:00Z"))).toBe("Selamat sore"); // 16:00
    expect(greeting(new Date("2026-12-18T14:00:00Z"))).toBe("Selamat malam"); // 21:00
    expect(greeting(new Date("2026-12-17T20:00:00Z"))).toBe("Selamat malam"); // 03:00
  });

  it("counts days late", () => {
    expect(daysLate("2026-12-18", new Date("2026-12-10T00:00:00Z"))).toBe(8);
    expect(daysLate("2026-12-18", "2026-12-21")).toBe(-3);
    expect(daysLate("2027-01-02", "2026-12-31")).toBe(2);
  });
});
