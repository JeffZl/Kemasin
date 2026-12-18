import { describe, expect, it } from "vitest";
import { normalizeMatrix, permissionKey } from "./permission-matrix";
import { ACTIONS, MODULES } from "./permissions";
import { companySettingSchema, generalSettingSchema, taxSettingSchema } from "./settings-schemas";
import {
  accountFormSchema,
  companyFormSchema,
  generalFormSchema,
  notificationFormSchema,
  taxFormSchema,
} from "./validators/settings";

describe("stored settings", () => {
  it("fill in defaults for missing or broken fields", () => {
    expect(taxSettingSchema.parse({ ppnRate: "x" })).toEqual({
      ppnRate: 11,
      includeTaxByDefault: true,
    });
    expect(generalSettingSchema.parse({})).toEqual({
      defaultWarehouseId: null,
      defaultPaymentTermDays: 0,
    });
    expect(companySettingSchema.parse({ name: "PT Maju" }).npwp).toBe("");
  });
});

describe("settings forms", () => {
  it("keeps NPWP as digits and accepts 15 or 16 of them", () => {
    const base = { name: "PT Maju", address: "", phone: "", email: "" };
    expect(companyFormSchema.parse({ ...base, npwp: "01.234.567.8-901.000" }).npwp).toBe(
      "012345678901000",
    );
    expect(companyFormSchema.parse({ ...base, npwp: "3578 0123 4567 8901" }).npwp).toBe(
      "3578012345678901",
    );
    expect(companyFormSchema.safeParse({ ...base, npwp: "1234" }).error?.issues[0].message).toBe(
      "NPWP harus 15 atau 16 digit.",
    );
    expect(companyFormSchema.parse({ ...base, npwp: "" })).toMatchObject({
      address: "",
      phone: "",
    });
  });

  it("checks the email only when filled", () => {
    const base = { name: "PT Maju", address: "", phone: "", npwp: "" };
    expect(companyFormSchema.safeParse({ ...base, email: "" }).success).toBe(true);
    expect(companyFormSchema.safeParse({ ...base, email: "salah" }).success).toBe(false);
  });

  it("reads the PPN rate as a number up to 100", () => {
    expect(taxFormSchema.parse({ ppnRate: "12", includeTaxByDefault: false })).toEqual({
      ppnRate: 12,
      includeTaxByDefault: false,
    });
    expect(taxFormSchema.safeParse({ ppnRate: "101", includeTaxByDefault: true }).success).toBe(
      false,
    );
    expect(taxFormSchema.safeParse({ ppnRate: "-1", includeTaxByDefault: true }).success).toBe(
      false,
    );
  });

  it("allows no default warehouse and bounds the term and reminder", () => {
    expect(
      generalFormSchema.parse({ defaultWarehouseId: "", defaultPaymentTermDays: "30" }),
    ).toEqual({ defaultWarehouseId: null, defaultPaymentTermDays: 30 });
    expect(
      generalFormSchema.safeParse({ defaultWarehouseId: "", defaultPaymentTermDays: "400" })
        .success,
    ).toBe(false);
    expect(
      notificationFormSchema.safeParse({
        lowStock: true,
        overdueInvoices: true,
        dueSoonDays: "2.5",
      }).success,
    ).toBe(false);
  });

  it("validates the own account", () => {
    expect(accountFormSchema.parse({ fullName: " Budi ", phone: "" })).toEqual({
      fullName: "Budi",
      phone: null,
    });
  });
});

describe("permission grid", () => {
  it("always gives the owner everything", () => {
    const rows = normalizeMatrix([]);
    expect(rows.filter((r) => r.role === "owner")).toHaveLength(MODULES.length * ACTIONS.length);
    expect(rows.every((r) => r.role === "owner")).toBe(true);
  });

  it("adds view when another action is ticked", () => {
    const rows = normalizeMatrix([permissionKey("sales", "retur", "create")]).filter(
      (r) => r.role === "sales",
    );
    expect(rows.map((r) => r.action)).toEqual(["view", "create"]);
  });

  it("ignores unknown keys", () => {
    const rows = normalizeMatrix(["hacker:produk:view", "sales:produk:fly"]);
    expect(rows.some((r) => r.role !== "owner")).toBe(false);
  });
});
