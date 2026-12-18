import { describe, expect, it } from "vitest";
import {
  canStep,
  checkDownPayment,
  downPaymentApplied,
  isEditable,
  planAllocation,
} from "./pre-order-rules";
import { downPaymentSchema, preOrderSchema } from "./validators/pre-order";

const A = "0190a000-0000-7000-8000-00000000000a";
const B = "0190a000-0000-7000-8000-00000000000b";
const C = "0190a000-0000-7000-8000-00000000000c";

describe("preorder steps", () => {
  it("goes draft → confirmed → allocated → converted", () => {
    expect(canStep("draft", "confirm")).toBe(true);
    expect(canStep("confirmed", "allocate")).toBe(true);
    expect(canStep("allocated", "convert")).toBe(true);
    expect(canStep("confirmed", "convert")).toBe(false);
    expect(canStep("allocated", "allocate")).toBe(false);
  });

  it("cancels until converted and edits only drafts", () => {
    expect(canStep("allocated", "cancel")).toBe(true);
    expect(canStep("converted", "cancel")).toBe(false);
    expect(isEditable("draft")).toBe(true);
    expect(isEditable("confirmed")).toBe(false);
  });
});

describe("down payment", () => {
  it("must be within the total", () => {
    expect(checkDownPayment("0", "1000")).toBeNull();
    expect(checkDownPayment("1000", "1000")).toBeNull();
    expect(checkDownPayment("1000.01", "1000")).toBe("DP tidak boleh melebihi total preorder.");
  });

  it("pays at most the invoice total", () => {
    expect(downPaymentApplied("500", "2000").toString()).toBe("500");
    expect(downPaymentApplied("2500", "2000").toString()).toBe("2000");
    expect(downPaymentApplied("0", "2000").toString()).toBe("0");
  });

  it("needs a method and date when recorded", () => {
    expect(
      downPaymentSchema.safeParse({ paymentDate: "2026-12-18", method: "", reference: "" }).error
        ?.issues[0].message,
    ).toBe("Pilih metode pembayaran DP.");
    expect(
      downPaymentSchema.parse({ paymentDate: "2026-12-18", method: "cash", reference: " " }),
    ).toEqual({ paymentDate: "2026-12-18", method: "cash", reference: null });
  });
});

describe("allocation", () => {
  const items = [
    { id: "i1", productId: A, quantity: "10", allocatedQuantity: "0" },
    { id: "i2", productId: B, quantity: "5", allocatedQuantity: "2" },
    { id: "i3", productId: C, quantity: "4", allocatedQuantity: "4" },
  ];

  it("reserves what is free and reports a partial allocation", () => {
    const plan = planAllocation(
      items,
      new Map([
        [A, "6"],
        [B, "10"],
      ]),
    );
    expect(plan.ok && plan.complete).toBe(false);
    expect(plan.ok && plan.lines.map((l) => [l.itemId, l.quantity.toString()])).toEqual([
      ["i1", "6"],
      ["i2", "3"],
    ]);
  });

  it("is complete when every line is covered", () => {
    const plan = planAllocation(
      items,
      new Map([
        [A, "12"],
        [B, "3"],
      ]),
    );
    expect(plan.ok && plan.complete).toBe(true);
  });

  it("refuses when nothing is free, even with reservations above stock", () => {
    const plan = planAllocation(items, new Map([[A, "-2"]]));
    expect(plan).toEqual({
      ok: false,
      error: "Belum ada stok bebas di gudang untuk dialokasikan.",
    });
  });
});

describe("preorder form", () => {
  const base = {
    customerId: A,
    warehouseId: B,
    orderDate: "2026-12-18",
    eta: "",
    includeTax: true,
    discountAmount: "",
    downPayment: "",
    notes: "",
    items: JSON.stringify([{ productId: C, quantity: "5", unitPrice: "1000", discount: "" }]),
  };

  it("defaults DP and discount to zero and ETA to none", () => {
    expect(preOrderSchema.parse(base)).toMatchObject({
      eta: null,
      downPayment: "0",
      discountAmount: "0",
    });
  });

  it("rejects an ETA before the preorder date", () => {
    const result = preOrderSchema.safeParse({ ...base, eta: "2026-12-01" });
    expect(result.error?.issues[0].path).toEqual(["eta"]);
  });
});
