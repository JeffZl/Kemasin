import { describe, expect, it } from "vitest";
import { productSchema } from "./product";

const valid = {
  sku: " krs-htm-24 ",
  name: "Kresek Hitam 24",
  categoryId: "0193f0a0-0000-7000-8000-000000000001",
  unitId: "0193f0a0-0000-7000-8000-0000000000b1",
  size: "",
  specification: "",
  description: "",
  purchasePrice: "8500",
  sellingPrice: "10000.50",
  minStock: "20",
};

describe("productSchema", () => {
  it("normalises a valid product", () => {
    const r = productSchema.parse(valid);
    expect(r).toMatchObject({
      sku: "KRS-HTM-24",
      size: null,
      specification: null,
      description: null,
      purchasePrice: "8500",
      sellingPrice: "10000.5",
    });
  });

  it("rejects bad SKUs, prices and decimals with Indonesian messages", () => {
    const r = productSchema.safeParse({
      ...valid,
      sku: "KRS HTM",
      sellingPrice: "1.000,5",
      purchasePrice: "100.123",
      minStock: "-1",
      specification: "x".repeat(151),
    });
    expect(r.success).toBe(false);
    const fields = Object.fromEntries(r.error!.issues.map((i) => [i.path[0], i.message]));
    expect(fields).toEqual({
      sku: "SKU hanya boleh huruf, angka, dan - _ . /",
      sellingPrice: "Harga jual harus berupa angka.",
      purchasePrice: "Harga beli maksimal 2 angka di belakang koma.",
      minStock: "Stok minimum harus berupa angka.",
      specification: "Spesifikasi maksimal 150 karakter.",
    });
  });

  it("requires category and unit", () => {
    const r = productSchema.safeParse({ ...valid, categoryId: "", unitId: "" });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["categoryId", "unitId"]);
  });
});
