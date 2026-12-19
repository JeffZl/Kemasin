import { z } from "zod";
import { parseOptions } from "@/lib/product-field-rules";
import { optionalText } from "./common";

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal(""), z.null()])
  .transform((v) => v === "on" || v === "true");

const base = {
  name: z
    .string()
    .trim()
    .min(2, "Nama kolom minimal 2 karakter.")
    .max(40, "Nama kolom maksimal 40 karakter."),
  options: z.string().max(2000, "Pilihan terlalu panjang.").transform(parseOptions),
  suffix: optionalText(10, "Satuan angka"),
  required: checkbox,
  categoryId: z.union([z.literal("").transform(() => null), z.uuid("Kategori tidak valid.")]),
};

type Shape = { type: "text" | "number" | "choice"; options: string[]; suffix: string | null };

/** Choice fields need at least two options; only number fields keep a suffix. */
function tidy<T extends Shape>(value: T, ctx: z.RefinementCtx): T {
  if (value.type === "choice" && value.options.length < 2) {
    ctx.addIssue({ code: "custom", path: ["options"], message: "Isi minimal 2 pilihan." });
  }
  return {
    ...value,
    options: value.type === "choice" ? value.options : [],
    suffix: value.type === "number" ? value.suffix : null,
  };
}

export const productFieldSchema = z
  .object({ ...base, type: z.enum(["text", "number", "choice"], { error: "Pilih jenis kolom." }) })
  .transform(tidy);

/** The type can't change once created: values already saved depend on it. */
export const updateProductFieldSchema = z
  .object({ ...base, id: z.uuid(), type: z.enum(["text", "number", "choice"]) })
  .transform(tidy);

export type ProductFieldInput = z.infer<typeof productFieldSchema>;
