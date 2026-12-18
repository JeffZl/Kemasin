import { describe, expect, it } from "vitest";
import { cn, formatCompactCurrency, formatCurrency, formatDate, formatNumber } from "./utils";

// Intl uses non-breaking / narrow spaces; normalise for readable assertions.
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("cn", () => {
  it("joins classes and drops falsy values", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });

  it("lets later Tailwind utilities win", () => {
    expect(cn("px-2 text-sm", "px-4")).toBe("text-sm px-4");
  });
});

describe("formatCurrency", () => {
  it("formats Rupiah without decimals by default", () => {
    expect(plain(formatCurrency(1500000))).toBe("Rp 1.500.000");
  });

  it("accepts numeric strings and Decimal-like objects", () => {
    expect(plain(formatCurrency("250000.4"))).toBe("Rp 250.000");
    expect(plain(formatCurrency({ toString: () => "12500" }))).toBe("Rp 12.500");
  });

  it("supports fraction digits", () => {
    expect(plain(formatCurrency(1234.5, { fractionDigits: 2 }))).toBe("Rp 1.234,50");
  });

  it("formats negatives", () => {
    expect(plain(formatCurrency(-5000))).toBe("-Rp 5.000");
  });

  it("returns the fallback for empty or invalid input", () => {
    expect(formatCurrency(null)).toBe("-");
    expect(formatCurrency(undefined)).toBe("-");
    expect(formatCurrency("abc")).toBe("-");
    expect(formatCurrency(null, { fallback: "Rp 0" })).toBe("Rp 0");
  });
});

describe("formatNumber", () => {
  it("uses Indonesian separators", () => {
    expect(formatNumber(1234.5)).toBe("1.234,5");
    expect(formatNumber(1000000)).toBe("1.000.000");
  });

  it("rounds to max fraction digits", () => {
    expect(formatNumber(1.23456)).toBe("1,23");
    expect(formatNumber(1.23456, { maxFractionDigits: 0 })).toBe("1");
  });

  it("returns the fallback for invalid input", () => {
    expect(formatNumber(Number.NaN)).toBe("-");
  });
});

describe("formatDate", () => {
  // 2026-12-17 20:30 UTC = 2026-12-18 03:30 WIB
  const date = new Date("2026-12-17T20:30:00Z");

  it("converts to WIB", () => {
    expect(formatDate(date, "short")).toBe("18/12/2026");
  });

  it("supports medium, long and datetime styles", () => {
    expect(formatDate(date)).toBe("18 Des 2026");
    expect(formatDate(date, "long")).toBe("18 Desember 2026");
    expect(plain(formatDate(date, "datetime"))).toBe("18 Des 2026, 03.30");
  });

  it("accepts ISO strings", () => {
    expect(formatDate("2026-01-05T00:00:00+07:00", "long")).toBe("5 Januari 2026");
  });

  it("returns the fallback for empty or invalid input", () => {
    expect(formatDate(null)).toBe("-");
    expect(formatDate("")).toBe("-");
    expect(formatDate("not a date")).toBe("-");
  });
});

describe("formatCompactCurrency", () => {
  it("shortens large amounts the Indonesian way", () => {
    const plain = (v: string) => v.replace(/\u00a0/g, " ");
    expect(plain(formatCompactCurrency(25_000_000))).toBe("Rp 25 jt");
    expect(plain(formatCompactCurrency("1234000000"))).toBe("Rp 1,2 M");
    expect(formatCompactCurrency(null)).toBe("-");
  });
});
