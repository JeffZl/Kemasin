import { describe, expect, it } from "vitest";
import { canStep, checkCredit, findShortages } from "./sales-order-rules";
import { salesOrderSchema } from "./validators/sales-order";

describe("sales order steps", () => {
  it("allows only the documented transitions", () => {
    expect(canStep("draft", "confirm")).toBe(true);
    expect(canStep("confirmed", "ship")).toBe(true);
    expect(canStep("shipping", "complete")).toBe(true);
    expect(canStep("confirmed", "cancel")).toBe(true);
    expect(canStep("shipping", "cancel")).toBe(false);
    expect(canStep("draft", "ship")).toBe(false);
    expect(canStep("completed", "complete")).toBe(false);
  });
});

describe("checkCredit", () => {
  it("never blocks cash customers", () => {
    expect(checkCredit("0", "999999", "5000")).toEqual({ ok: true, cash: true });
  });

  it("blocks when exposure plus the order exceeds the limit", () => {
    expect(checkCredit("1000000", "600000", "400000")).toMatchObject({ ok: true });
    const r = checkCredit("1000000", "600000", "450000");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.exceededBy.toString()).toBe("50000");
  });
});

describe("findShortages", () => {
  it("compares needed quantity with stock minus reserved", () => {
    const stock = new Map([
      ["a", { quantity: "10", reserved: "3" }],
      ["b", { quantity: "5", reserved: "0" }],
    ]);
    const r = findShortages(
      [
        { productId: "a", quantity: "8" },
        { productId: "b", quantity: "5" },
        { productId: "c", quantity: "1" },
      ],
      stock,
    );
    expect(r.map((s) => [s.productId, s.needed.toString(), s.available.toString()])).toEqual([
      ["a", "8", "7"],
      ["c", "1", "0"],
    ]);
  });
});

describe("salesOrderSchema", () => {
  const id = (n: number) => `0193f0a0-0000-7000-8000-00000000000${n}`;
  const base = {
    customerId: id(1),
    warehouseId: id(2),
    orderDate: "2026-12-17",
    includeTax: true,
    discountAmount: "",
    notes: "",
  };

  it("parses lines from JSON and defaults empty discounts to 0", () => {
    const r = salesOrderSchema.parse({
      ...base,
      items: JSON.stringify([{ productId: id(3), quantity: "2", unitPrice: "1500", discount: "" }]),
    });
    expect(r.items).toEqual([
      { productId: id(3), quantity: "2", unitPrice: "1500", discount: "0" },
    ]);
    expect(r.discountAmount).toBe("0");
  });

  it("reports line errors with their index", () => {
    const r = salesOrderSchema.safeParse({
      ...base,
      items: JSON.stringify([
        { productId: id(3), quantity: "0", unitPrice: "1500", discount: "" },
        { productId: id(3), quantity: "1", unitPrice: "1500", discount: "" },
      ]),
    });
    expect(r.error?.issues.map((i) => [i.path.join("."), i.message])).toEqual([
      ["items.0.quantity", "Jumlah harus lebih dari 0."],
      ["items.1.productId", "Produk sudah ada di baris lain."],
    ]);
  });

  it("requires at least one line", () => {
    const r = salesOrderSchema.safeParse({ ...base, items: "[]" });
    expect(r.error?.issues[0].message).toBe("Tambahkan minimal satu produk.");
  });
});
