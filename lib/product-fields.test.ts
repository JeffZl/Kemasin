import { describe, expect, it } from "vitest";
import {
  type FieldDef,
  asAttributes,
  attributeInput,
  fieldsForCategory,
  formatAttribute,
  mergeAttributes,
  parseAttributes,
  parseNumber,
  parseOptions,
} from "./product-field-rules";
import { fitsUnit, wholeNumberMessage } from "./unit-rules";
import { productFieldSchema } from "./validators/product-field";
import { unitSchema } from "./validators/unit";

const CAT = "0193f0a0-0000-7000-8000-00000000000a";
const field = (f: Partial<FieldDef> & Pick<FieldDef, "id" | "type">): FieldDef => ({
  name: f.id,
  options: [],
  suffix: null,
  required: false,
  categoryId: null,
  isActive: true,
  ...f,
});

const color = field({ id: "warna", name: "Warna", type: "choice", options: ["Merah", "Biru"] });
const weight = field({ id: "berat", name: "Berat", type: "number", suffix: "kg", required: true });
const brand = field({ id: "merek", name: "Merek", type: "text", categoryId: CAT });
const old = field({ id: "lama", type: "text", isActive: false });

describe("fieldsForCategory", () => {
  it("gives the all-category fields plus the category's own, active only", () => {
    const all = [color, weight, brand, old];
    expect(fieldsForCategory(all, CAT).map((f) => f.id)).toEqual(["warna", "berat", "merek"]);
    expect(fieldsForCategory(all, null).map((f) => f.id)).toEqual(["warna", "berat"]);
    expect(fieldsForCategory(all, "other").map((f) => f.id)).toEqual(["warna", "berat"]);
  });
});

describe("parseAttributes", () => {
  const fields = [color, weight, brand];

  it("keeps valid values, numbers as numbers, and drops empty optional ones", () => {
    expect(parseAttributes(fields, { warna: "Biru", berat: "2,5", merek: " ", x: "y" })).toEqual({
      ok: true,
      values: { warna: "Biru", berat: 2.5 },
    });
  });

  it("reports missing, non-numeric and unknown choices in Indonesian", () => {
    expect(parseAttributes(fields, { warna: "Hijau", berat: "" })).toEqual({
      ok: false,
      errors: { warna: "Pilih warna dari daftar.", berat: "Berat wajib diisi." },
    });
    expect(parseAttributes([weight], { berat: "1.000,5" })).toEqual({
      ok: false,
      errors: { berat: "Berat harus berupa angka tanpa titik ribuan, mis. 1000 atau 2,5." },
    });
  });

  it("keeps values of inactive fields when saving", () => {
    expect(mergeAttributes({ lama: "x", warna: "Merah" }, new Set(["lama"]), { berat: 3 })).toEqual(
      { lama: "x", berat: 3 },
    );
  });
});

describe("attribute display", () => {
  it("reads only string and number values from the JSON column", () => {
    expect(asAttributes({ a: "x", b: 2, c: null, d: [1], e: { f: 1 } })).toEqual({ a: "x", b: 2 });
    expect(asAttributes(null)).toEqual({});
    expect(asAttributes([1, 2])).toEqual({});
  });

  it("formats numbers the Indonesian way with the suffix", () => {
    expect(formatAttribute(weight, 1250.5)).toBe("1.250,5 kg");
    expect(formatAttribute(color, "Merah")).toBe("Merah");
    expect(attributeInput(2.5)).toBe("2,5");
    expect(attributeInput(undefined)).toBe("");
  });

  it("parses numbers and options", () => {
    expect(parseNumber("2.5")).toBe(2.5);
    expect(parseNumber("-3")).toBe(-3);
    expect(parseNumber("1.000")).toBeNull();
    expect(parseNumber("1000")).toBe(1000);
    expect(parseNumber("abc")).toBeNull();
    expect(parseOptions("Merah, Biru\nmerah\n\n Hijau ")).toEqual(["Merah", "Biru", "Hijau"]);
  });
});

describe("productFieldSchema", () => {
  const base = { name: "Warna", options: "", suffix: "", required: null, categoryId: "" };

  it("needs at least two choices and keeps only what the type uses", () => {
    expect(
      productFieldSchema.safeParse({ ...base, type: "choice", options: "Merah" }).success,
    ).toBe(false);
    expect(
      productFieldSchema.parse({
        ...base,
        type: "number",
        options: "a,b",
        suffix: "kg",
        required: "on",
      }),
    ).toMatchObject({
      type: "number",
      options: [],
      suffix: "kg",
      required: true,
      categoryId: null,
    });
    expect(
      productFieldSchema.parse({ ...base, type: "text", suffix: "kg", categoryId: CAT }),
    ).toMatchObject({ suffix: null, categoryId: CAT });
  });
});

describe("units", () => {
  it("allows fractions only where the unit does", () => {
    expect(fitsUnit("2.5", { allowsFraction: false })).toBe(false);
    expect(fitsUnit("3.000", { allowsFraction: false })).toBe(true);
    expect(fitsUnit("2.5", { allowsFraction: true })).toBe(true);
    expect(wholeNumberMessage("Kresek", "Bal")).toBe(
      "Kresek: jumlah dalam bal harus bilangan bulat.",
    );
  });

  it("validates unit names", () => {
    expect(unitSchema.parse({ name: " Liter ", allowsFraction: "on" })).toEqual({
      name: "Liter",
      allowsFraction: true,
    });
    expect(unitSchema.safeParse({ name: "", allowsFraction: null }).success).toBe(false);
  });
});
