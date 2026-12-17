import { describe, expect, it } from "vitest";
import { calculateTotals } from "./tax";

const str = (t: ReturnType<typeof calculateTotals>) => ({
  lines: t.lines.map((l) => l.lineTotal.toFixed(2)),
  subtotal: t.subtotal.toFixed(2),
  discount: t.discountAmount.toFixed(2),
  rate: t.taxRate.toFixed(2),
  tax: t.taxAmount.toFixed(2),
  total: t.total.toFixed(2),
});

describe("calculateTotals", () => {
  it("adds PPN on top of the subtotal", () => {
    const t = calculateTotals(
      [
        { quantity: 10, unitPrice: 15000 },
        { quantity: "2.5", unitPrice: "42000", discount: 5000 },
      ],
      { includeTax: true, taxRate: 11 },
    );
    expect(str(t)).toEqual({
      lines: ["150000.00", "100000.00"],
      subtotal: "250000.00",
      discount: "0.00",
      rate: "11.00",
      tax: "27500.00",
      total: "277500.00",
    });
  });

  it("charges no tax when PPN is off, whatever the rate", () => {
    const t = calculateTotals([{ quantity: 3, unitPrice: 1000 }], {
      includeTax: false,
      taxRate: 11,
    });
    expect(str(t)).toMatchObject({ rate: "0.00", tax: "0.00", total: "3000.00" });
  });

  it("applies the document discount before tax", () => {
    const t = calculateTotals([{ quantity: 1, unitPrice: 100000 }], {
      includeTax: true,
      taxRate: 11,
      discountAmount: 10000,
    });
    expect(str(t)).toMatchObject({ tax: "9900.00", total: "99900.00" });
  });

  it("rounds money half-up to 2 decimals without float errors", () => {
    const t = calculateTotals([{ quantity: "0.333", unitPrice: "1000.05" }], {
      includeTax: true,
      taxRate: 11,
    });
    // 0.333 × 1000.05 = 333.01665 → 333.02; tax 36.6322 → 36.63
    expect(str(t)).toMatchObject({ subtotal: "333.02", tax: "36.63", total: "369.65" });
  });

  it("rejects invalid input", () => {
    const opts = { includeTax: true, taxRate: 11 };
    expect(() => calculateTotals([{ quantity: 0, unitPrice: 1 }], opts)).toThrow();
    expect(() => calculateTotals([{ quantity: 1, unitPrice: -1 }], opts)).toThrow();
    expect(() => calculateTotals([{ quantity: 1, unitPrice: 10, discount: 11 }], opts)).toThrow();
    expect(() =>
      calculateTotals([{ quantity: 1, unitPrice: 10 }], { ...opts, discountAmount: 20 }),
    ).toThrow();
  });
});
