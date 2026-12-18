import { describe, expect, it } from "vitest";
import {
  allocateOldestFirst,
  checkAllocations,
  invoiceStatusFor,
  sortOldestFirst,
} from "./payment-rules";
import { paymentSchema } from "./validators/payment";

const A = "0190a000-0000-7000-8000-00000000000a";
const B = "0190a000-0000-7000-8000-00000000000b";
const C = "0190a000-0000-7000-8000-00000000000c";

// B is due first, then A; C is due with A but issued later.
const invoices = [
  {
    id: A,
    number: "INV/2612/0002",
    issueDate: "2026-11-01",
    dueDate: "2026-12-01",
    total: "1000",
    paidAmount: "200",
  },
  {
    id: B,
    number: "INV/2612/0001",
    issueDate: "2026-10-01",
    dueDate: "2026-11-01",
    total: "500",
    paidAmount: "0",
  },
  {
    id: C,
    number: "INV/2612/0003",
    issueDate: "2026-11-05",
    dueDate: "2026-12-01",
    total: "300",
    paidAmount: "0",
  },
];
const split = (r: ReturnType<typeof allocateOldestFirst>) =>
  r.ok ? r.allocations.map((a) => [a.invoiceId, a.amount.toString()]) : r.message;

describe("allocateOldestFirst", () => {
  it("orders by due date, then issue date", () => {
    expect(sortOldestFirst(invoices).map((i) => i.id)).toEqual([B, A, C]);
  });

  it("pays off the oldest invoice before the next", () => {
    expect(split(allocateOldestFirst(invoices, "700"))).toEqual([
      [B, "500"],
      [A, "200"],
    ]);
  });

  it("covers everything outstanding exactly", () => {
    expect(split(allocateOldestFirst(invoices, "1600"))).toEqual([
      [B, "500"],
      [A, "800"],
      [C, "300"],
    ]);
  });

  it("refuses more than the customer owes", () => {
    expect(allocateOldestFirst(invoices, "1600.01")).toMatchObject({ ok: false });
  });
});

describe("checkAllocations", () => {
  it("accepts a split that adds up, dropping zero lines", () => {
    const r = checkAllocations(invoices, "400", [
      { invoiceId: C, amount: "300" },
      { invoiceId: A, amount: "100" },
      { invoiceId: B, amount: "0" },
    ]);
    expect(split(r)).toEqual([
      [C, "300"],
      [A, "100"],
    ]);
  });

  it("refuses more than an invoice still owes", () => {
    expect(checkAllocations(invoices, "900", [{ invoiceId: A, amount: "900" }])).toMatchObject({
      ok: false,
      invoiceId: A,
    });
  });

  it("refuses a split that doesn't match the payment", () => {
    const r = checkAllocations(invoices, "500", [{ invoiceId: B, amount: "400" }]);
    expect(r).toMatchObject({ ok: false });
  });

  it("refuses an invoice that isn't open for the customer", () => {
    const r = checkAllocations(invoices, "1", [{ invoiceId: "other", amount: "1" }]);
    expect(r).toMatchObject({ ok: false });
  });
});

describe("invoiceStatusFor", () => {
  it("follows the paid amount", () => {
    expect(invoiceStatusFor("unpaid", "1000", "0")).toBe("unpaid");
    expect(invoiceStatusFor("unpaid", "1000", "1")).toBe("partial");
    expect(invoiceStatusFor("partial", "1000", "1000")).toBe("paid");
    expect(invoiceStatusFor("paid", "1000", "999")).toBe("partial");
    expect(invoiceStatusFor("cancelled", "1000", "0")).toBe("cancelled");
  });
});

describe("payment validation", () => {
  it("needs a positive amount and a method", () => {
    const r = paymentSchema.safeParse({
      customerId: A,
      paymentDate: "2026-12-17",
      amount: "0",
      method: "",
      reference: "",
      notes: "",
      allocationMode: "auto",
      allocations: "[]",
    });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["amount", "method"]);
  });
});
