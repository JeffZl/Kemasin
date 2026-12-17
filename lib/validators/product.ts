import { z } from "zod";
import { MATERIALS, PRODUCT_UNITS } from "@/lib/product";
import { decimalString, optionalDecimalString, optionalText } from "./common";

export const SKU_RE = /^[A-Z0-9][A-Z0-9\-_./]*$/;

const sku = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "SKU minimal 2 karakter.")
  .max(40, "SKU maksimal 40 karakter.")
  .regex(SKU_RE, "SKU hanya boleh huruf, angka, dan - _ . /");

const price = (label: string) => decimalString({ label, scale: 2, max: 1e12 });

export const productSchema = z.object({
  sku,
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(150, "Nama maksimal 150 karakter."),
  categoryId: z.uuid("Pilih kategori."),
  unit: z.enum(PRODUCT_UNITS, { error: "Pilih satuan." }),
  material: z.enum([...MATERIALS, ""], { error: "Pilih bahan." }).transform((v) => v || null),
  size: optionalText(50, "Ukuran"),
  thickness: optionalDecimalString({
    label: "Ketebalan",
    scale: 2,
    max: 999_999,
    exclusiveMin: true,
  }),
  description: optionalText(1000, "Deskripsi"),
  purchasePrice: price("Harga beli"),
  sellingPrice: price("Harga jual"),
  minStock: decimalString({ label: "Stok minimum", scale: 3, max: 1e11 }),
});

export const updateProductSchema = productSchema.extend({ id: z.uuid() });

export type ProductInput = z.infer<typeof productSchema>;

export const PRODUCT_FIELDS = [
  "sku",
  "name",
  "categoryId",
  "unit",
  "material",
  "size",
  "thickness",
  "description",
  "purchasePrice",
  "sellingPrice",
  "minStock",
] as const;

/** Reads the product fields from a form, missing ones as "". */
export function productFormValues(
  formData: FormData,
): Record<(typeof PRODUCT_FIELDS)[number], string> {
  return Object.fromEntries(
    PRODUCT_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  ) as Record<(typeof PRODUCT_FIELDS)[number], string>;
}

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama kategori minimal 2 karakter.")
    .max(60, "Nama kategori maksimal 60 karakter."),
  description: optionalText(200, "Deskripsi"),
});

export const updateCategorySchema = categorySchema.extend({ id: z.uuid() });
export const idSchema = z.object({ id: z.uuid() });
