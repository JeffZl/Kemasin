import { describe, expect, it } from "vitest";
import { canReceive, canStep, planReceipt } from "./purchase-order-rules";
import { goodsReceiptSchema, purchaseOrderSchema } from "./validators/purchase-order";

const A = "0190a000-0000-7000-8000-00000000000a";
const B = "0190a000-0000-7000-8000-00000000000b";

describe("purchase order steps", () => {
  it("allows only the documented transitions", () => {
    expect(canStep("draft", "order")).toBe(true);
    expect(canStep("ordered", "cancel")).toBe(true);
    expect(canStep("partially_received", "cancel")).toBe(false);
    expect(canStep("partially_received", "complete")).toBe(true);
    expect(canStep("received", "complete")).toBe(true);
    expect(canStep("ordered", "complete")).toBe(false);
    expect(canStep("completed", "order")).toBe(false);
  });

  it("receives only while the PO is with the supplier", () => {
    expect(canReceive("ordered")).toBe(true);
    expect(canReceive("partially_received")).toBe(true);
    expect(canReceive("draft")).toBe(false);
    expect(canReceive("received")).toBe(false);
    expect(canReceive("cancelled")).toBe(false);
  });
});

describe("planReceipt", () => {
  const items = [
    { id: A, quantity: "10", receivedQuantity: "4" },
    { id: B, quantity: "5", receivedQuantity: "0" },
  ];

  it("drops zero lines and reports a partial receipt", () => {
    const r = planReceipt(items, [
      { itemId: A, quantity: "6" },
      { itemId: B, quantity: "0" },
    ]);
    expect(r.ok).toBe(true);
    expect(r.ok && r.lines.map((l) => [l.itemId, l.quantity.toString()])).toEqual([[A, "6"]]);
    expect(r.ok && r.fullyReceived).toBe(false);
  });

  it("reports a full receipt when nothing is outstanding", () => {
    const r = planReceipt(items, [
      { itemId: A, quantity: "6" },
      { itemId: B, quantity: "5" },
    ]);
    expect(r.ok && r.fullyReceived).toBe(true);
  });

  it("refuses more than the outstanding quantity", () => {
    const r = planReceipt(items, [{ itemId: A, quantity: "6.001" }]);
    expect(r).toMatchObject({ ok: false, itemId: A, message: "Melebihi sisa pesanan (sisa 6)." });
  });

  it("refuses an empty receipt and lines from another PO", () => {
    expect(planReceipt(items, [{ itemId: A, quantity: "0" }])).toMatchObject({ ok: false });
    expect(planReceipt(items, [{ itemId: "x", quantity: "1" }])).toMatchObject({ ok: false });
  });
});

describe("purchase order validation", () => {
  const base = {
    supplierId: A,
    warehouseId: B,
    orderDate: "2026-12-10",
    expectedDate: "",
    includeTax: true,
    notes: "",
    items: JSON.stringify([{ productId: A, quantity: "5", unitPrice: "1200" }]),
  };

  it("accepts a PO without an expected date", () => {
    const r = purchaseOrderSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data?.expectedDate).toBeNull();
  });

  it("refuses an expected date before the order date", () => {
    const r = purchaseOrderSchema.safeParse({ ...base, expectedDate: "2026-12-09" });
    expect(r.error?.issues[0]).toMatchObject({ path: ["expectedDate"] });
  });

  it("refuses the same product twice", () => {
    const line = { productId: A, quantity: "1", unitPrice: "1" };
    const r = purchaseOrderSchema.safeParse({ ...base, items: JSON.stringify([line, line]) });
    expect(r.error?.issues[0]).toMatchObject({
      path: ["items", 1, "productId"],
      message: "Produk sudah ada di baris lain.",
    });
  });

  it("treats an empty receipt quantity as 0", () => {
    const r = goodsReceiptSchema.safeParse({
      purchaseOrderId: A,
      receivedDate: "2026-12-17",
      notes: "",
      items: JSON.stringify([{ itemId: B, quantity: "" }]),
    });
    expect(r.data?.items).toEqual([{ itemId: B, quantity: "0" }]);
  });
});
