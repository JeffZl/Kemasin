import { describe, expect, it } from "vitest";
import { calculateMargin, isLowStock } from "./product";

describe("calculateMargin", () => {
  it("computes profit, margin and markup", () => {
    expect(calculateMargin("8000", "10000")).toEqual({
      profit: "2000.00",
      marginPercent: 20,
      markupPercent: 25,
    });
  });

  it("rounds percentages half-up to 1 decimal", () => {
    expect(calculateMargin(3, 4.5)).toMatchObject({ marginPercent: 33.3, markupPercent: 50 });
    expect(calculateMargin("7000", "10000.5")?.marginPercent).toBe(30);
  });

  it("reports a negative margin when selling below cost", () => {
    expect(calculateMargin("12000", "10000")).toMatchObject({
      profit: "-2000.00",
      marginPercent: -20,
    });
  });

  it("returns null percentages for zero prices and null for non-numbers", () => {
    expect(calculateMargin("0", "5000")).toMatchObject({ markupPercent: null, marginPercent: 100 });
    expect(calculateMargin("5000", "0")).toMatchObject({ marginPercent: null });
    expect(calculateMargin("", "5000")).toBeNull();
    expect(calculateMargin("abc", "5000")).toBeNull();
  });
});

describe("isLowStock", () => {
  it("is low only below a positive minimum", () => {
    expect(isLowStock("4", "5")).toBe(true);
    expect(isLowStock("5", "5")).toBe(false);
    expect(isLowStock("0", "0")).toBe(false);
  });
});
