import { z } from "zod";

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal(""), z.null()])
  .transform((v) => v === "on" || v === "true");

export const unitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama satuan wajib diisi.")
    .max(20, "Nama satuan maksimal 20 karakter."),
  allowsFraction: checkbox,
});

export const updateUnitSchema = unitSchema.extend({ id: z.uuid() });
