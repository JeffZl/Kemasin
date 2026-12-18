import { z } from "zod";
import { PAYMENT_METHODS } from "@/lib/payment-rules";
import { decimalString, optionalText } from "./common";
import { isoDateSchema, linesField, orderLineSchema } from "./sales-order";

const zeroIfEmpty = (label: string) =>
  z.union([z.literal("").transform(() => "0"), decimalString({ label, scale: 2, max: 1e12 })]);

export const preOrderSchema = z
  .object({
    customerId: z.uuid("Pilih customer."),
    warehouseId: z.uuid("Pilih gudang."),
    orderDate: isoDateSchema,
    eta: z
      .string()
      .trim()
      .transform((v) => v || null)
      .pipe(isoDateSchema.nullable()),
    includeTax: z.boolean(),
    discountAmount: zeroIfEmpty("Diskon"),
    downPayment: zeroIfEmpty("DP"),
    notes: optionalText(1000, "Catatan"),
    items: linesField(orderLineSchema),
  })
  .refine((v) => !v.eta || v.eta >= v.orderDate, {
    path: ["eta"],
    message: "Perkiraan barang ada tidak boleh sebelum tanggal preorder.",
  });

export const updatePreOrderSchema = preOrderSchema.and(z.object({ id: z.uuid() }));
export type PreOrderInput = z.infer<typeof preOrderSchema>;

export function preOrderFormValues(formData: FormData) {
  const get = (key: string) => String(formData.get(key) ?? "");
  return {
    customerId: get("customerId"),
    warehouseId: get("warehouseId"),
    orderDate: get("orderDate"),
    eta: get("eta"),
    includeTax: formData.get("includeTax") === "on",
    discountAmount: get("discountAmount"),
    downPayment: get("downPayment"),
    notes: get("notes"),
    items: get("items") || "[]",
  };
}

/** How the down payment was received; asked only when the preorder has one. */
export const downPaymentSchema = z.object({
  paymentDate: isoDateSchema,
  method: z.enum(PAYMENT_METHODS, { error: "Pilih metode pembayaran DP." }),
  reference: optionalText(100, "Referensi"),
});
export type DownPaymentInput = z.infer<typeof downPaymentSchema>;
