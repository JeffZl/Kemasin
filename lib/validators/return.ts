import { z } from "zod";
import { RETURN_CONDITIONS } from "@/lib/return-rules";
import { decimalString, jsonField, optionalText } from "./common";
import { isoDateSchema } from "./sales-order";

const returnLine = z.object({
  productId: z.uuid(),
  quantity: z.union([
    z.literal("").transform(() => "0"),
    decimalString({ label: "Jumlah retur", scale: 3, max: 1e9 }),
  ]),
  condition: z.enum(RETURN_CONDITIONS).nullable().default(null),
});

export const returnSchema = z
  .object({
    type: z.enum(["customer", "supplier"]),
    salesOrderId: z.uuid().nullable(),
    purchaseOrderId: z.uuid().nullable(),
    returnDate: isoDateSchema,
    reason: z
      .string()
      .trim()
      .min(5, "Tulis alasan retur (minimal 5 karakter).")
      .max(300, "Alasan maksimal 300 karakter."),
    notes: optionalText(1000, "Catatan"),
    items: jsonField(z.array(returnLine).min(1).max(100), "Baris retur tidak valid."),
  })
  .refine((v) => (v.type === "customer" ? v.salesOrderId : v.purchaseOrderId), {
    path: ["source"],
    message: "Pilih dokumen asal retur.",
  });

export type ReturnInput = z.infer<typeof returnSchema>;

export function returnFormValues(formData: FormData) {
  const id = (key: string) => String(formData.get(key) ?? "") || null;
  return {
    type: formData.get("type"),
    salesOrderId: id("salesOrderId"),
    purchaseOrderId: id("purchaseOrderId"),
    returnDate: String(formData.get("returnDate") ?? ""),
    reason: String(formData.get("reason") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    items: String(formData.get("items") ?? "[]"),
  };
}
