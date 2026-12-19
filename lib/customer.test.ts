import { describe, expect, it } from "vitest";
import { agingBucket, daysOverdue } from "./aging";
import { formatNpwp, segmentBadge } from "./customer";
import { formatMasterCode } from "./master-code";
import { customerSchema } from "./validators/customer";

describe("formatNpwp", () => {
  it("formats 15 and 16 digit NPWP", () => {
    expect(formatNpwp("012345678901000")).toBe("01.234.567.8-901.000");
    expect(formatNpwp("3174012345678901")).toBe("3174 0123 4567 8901");
    expect(formatNpwp(null)).toBe("-");
  });
});

describe("formatMasterCode", () => {
  it("pads to three digits and grows past 999", () => {
    expect(formatMasterCode("customer", 16)).toBe("CUS-016");
    expect(formatMasterCode("supplier", 1234)).toBe("SUP-1234");
  });
});

describe("aging", () => {
  // 17 Dec 2026, 23:30 WIB is still the 17th in Jakarta although it is the 17th 16:30 UTC.
  const today = new Date("2026-12-17T16:30:00Z");
  const due = (iso: string) => new Date(`${iso}T00:00:00Z`);

  it("counts whole days past due in WIB", () => {
    expect(daysOverdue(due("2026-12-17"), today)).toBe(0);
    expect(daysOverdue(due("2026-12-16"), today)).toBe(1);
    // 00:30 WIB on the 18th is already the next day.
    expect(daysOverdue(due("2026-12-17"), new Date("2026-12-17T17:30:00Z"))).toBe(1);
  });

  it("puts invoices in buckets", () => {
    expect(agingBucket(due("2026-12-20"), today)).toBe("current");
    expect(agingBucket(due("2026-12-17"), today)).toBe("current");
    expect(agingBucket(due("2026-11-17"), today)).toBe("1-30");
    expect(agingBucket(due("2026-11-16"), today)).toBe("31-60");
    expect(agingBucket(due("2026-09-18"), today)).toBe("61-90");
    expect(agingBucket(due("2026-09-17"), today)).toBe("90+");
  });
});

describe("customerSchema", () => {
  const valid = {
    name: "Toko Maju",
    segmentId: "0193f0a0-0000-7000-8000-000000000002",
    contactName: "",
    phone: "0812-3456",
    email: " Toko@Maju.ID ",
    address: "",
    city: "Bekasi",
    npwp: "01.234.567.8-901.000",
    creditLimit: "5000000",
    paymentTermDays: "30",
    salesId: "",
    notes: "",
  };

  it("normalises input", () => {
    expect(customerSchema.parse(valid)).toMatchObject({
      email: "toko@maju.id",
      npwp: "012345678901000",
      paymentTermDays: 30,
      salesId: null,
      contactName: null,
    });
  });

  it("rejects bad NPWP, email and term", () => {
    const r = customerSchema.safeParse({
      ...valid,
      npwp: "123",
      email: "x@",
      paymentTermDays: "400",
    });
    const fields = Object.fromEntries(r.error!.issues.map((i) => [i.path[0], i.message]));
    expect(fields).toEqual({
      npwp: "NPWP harus 15 atau 16 digit angka.",
      email: "Masukkan email yang valid.",
      paymentTermDays: "Termin maksimal 365 hari.",
    });
  });
});

describe("segmentBadge", () => {
  it("maps colours to badge classes and falls back to grey", () => {
    expect(segmentBadge("success")).toBe("badge-success");
    expect(segmentBadge("purple")).toBe("badge-secondary");
  });
});
