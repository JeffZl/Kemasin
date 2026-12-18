import { describe, expect, it } from "vitest";
import {
  canStep,
  planReturn,
  reduceInvoice,
  restocks,
  returnValue,
  splitCredit,
} from "./return-rules";
import { returnSchema } from "./validators/return";

const A = "0190a000-0000-7000-8000-00000000000a";
const B = "0190a000-0000-7000-8000-00000000000b";

const source = [
  { productId: A, name: "Plastik PP", quantity: "10", lineTotal: "95000" },
  { productId: B, name: "Kresek", quantity: "3", lineTotal: "10000" },
];

describe("return steps", () => {
  it("processes or rejects only waiting returns", () => {
    expect(canStep("draft", "complete")).toBe(true);
    expect(canStep("draft", "reject")).toBe(true);
    expect(canStep("completed", "reject")).toBe(false);
  });

  it("restocks good goods only", () => {
    expect(restocks("baik")).toBe(true);
    expect(restocks(null)).toBe(true);
    expect(restocks("rusak")).toBe(false);
  });
});

describe("planning a return", () => {
  it("prices lines at the net unit value and skips empty lines", () => {
    const plan = planReturn(source, new Map(), [
      { productId: A, quantity: "2", condition: "baik" },
      { productId: B, quantity: "0" },
    ]);
    expect(
      plan.ok && plan.lines.map((l) => [l.unitPrice.toString(), l.lineTotal.toString()]),
    ).toEqual([["9500", "19000"]]);
    expect(plan.ok && plan.subtotal.toString()).toBe("19000");
  });

  it("rounds a repeating unit value to cents", () => {
    const plan = planReturn(source, new Map(), [{ productId: B, quantity: "1" }]);
    expect(plan.ok && plan.lines[0].unitPrice.toString()).toBe("3333.33");
  });

  it("refuses more than what is left after earlier returns", () => {
    const plan = planReturn(source, new Map([[A, "9"]]), [{ productId: A, quantity: "2" }]);
    expect(plan).toEqual({
      ok: false,
      error: "Plastik PP: melebihi jumlah yang bisa diretur (sisa 1).",
    });
  });

  it("refuses an empty return or a product not on the document", () => {
    expect(planReturn(source, new Map(), [{ productId: A, quantity: "0" }])).toEqual({
      ok: false,
      error: "Isi jumlah retur minimal di satu baris.",
    });
    expect(
      planReturn(source, new Map(), [
        { productId: "0190a000-0000-7000-8000-0000000000ff", quantity: "1" },
      ]).ok,
    ).toBe(false);
  });
});

describe("crediting the invoice", () => {
  it("applies the order discount and PPN in proportion", () => {
    // Lines 105.000, order total 111.000 after discount and PPN.
    expect(returnValue("19000", "105000", "111000").toString()).toBe("20085.71");
  });

  it("credits up to the open balance and refunds the rest", () => {
    const split = splitCredit("50000", "111000", "80000");
    expect([split.credited.toString(), split.refund.toString()]).toEqual(["31000", "19000"]);
    const paid = splitCredit("50000", "111000", "111000");
    expect([paid.credited.toString(), paid.refund.toString()]).toEqual(["0", "50000"]);
  });

  it("keeps subtotal plus tax equal to the new total", () => {
    const r = reduceInvoice({ subtotal: "100000", taxAmount: "11000", total: "111000" }, "22200");
    expect([r.total.toString(), r.taxAmount.toString(), r.subtotal.toString()]).toEqual([
      "88800",
      "8800",
      "80000",
    ]);
  });
});

describe("return form", () => {
  const base = {
    type: "customer",
    salesOrderId: A,
    purchaseOrderId: null,
    returnDate: "2026-12-18",
    reason: "Barang sobek",
    notes: "",
    items: JSON.stringify([{ productId: B, quantity: "1", condition: "rusak" }]),
  };

  it("needs a reason and a source document", () => {
    expect(returnSchema.safeParse({ ...base, reason: "x" }).error?.issues[0].path).toEqual([
      "reason",
    ]);
    expect(returnSchema.safeParse({ ...base, salesOrderId: null }).error?.issues[0].message).toBe(
      "Pilih dokumen asal retur.",
    );
  });

  it("reads empty quantities as zero", () => {
    const parsed = returnSchema.parse({
      ...base,
      items: JSON.stringify([{ productId: B, quantity: "", condition: null }]),
    });
    expect(parsed.items[0]).toEqual({ productId: B, quantity: "0", condition: null });
  });
});
