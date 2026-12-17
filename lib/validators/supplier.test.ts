import { describe, expect, it } from "vitest";
import { supplierSchema } from "./supplier";

describe("supplierSchema", () => {
  const valid = {
    name: " PT Plastik Jaya ",
    contactName: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    npwp: "",
    paymentTermDays: "45",
    notes: "",
  };

  it("normalises optional fields to null", () => {
    expect(supplierSchema.parse(valid)).toEqual({
      name: "PT Plastik Jaya",
      contactName: null,
      phone: null,
      email: null,
      address: null,
      city: null,
      npwp: null,
      paymentTermDays: 45,
      notes: null,
    });
  });

  it("requires a name and a whole-number term", () => {
    const r = supplierSchema.safeParse({ ...valid, name: "A", paymentTermDays: "7.5" });
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      "Nama minimal 2 karakter.",
      "Termin harus bilangan bulat (hari).",
    ]);
  });
});
