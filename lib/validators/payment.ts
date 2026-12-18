import { z } from "zod";
import { PAYMENT_METHODS } from "@/lib/payment-rules";
import { decimalString, jsonField, optionalText } from "./common";
import { isoDateSchema } from "./sales-order";

const allocationLine = z.object({
  invoiceId: z.uuid(),
  amount: z.union([
    z.literal("").transform(() => "0"),
    decimalString({ label: "Alokasi", scale: 2, max: 1e13 }),
  ]),
});

export const paymentSchema = z.object({
  customerId: z.uuid("Pilih customer."),
  paymentDate: isoDateSchema,
  amount: decimalString({ label: "Jumlah", scale: 2, max: 1e13, exclusiveMin: true }),
  method: z.enum(PAYMENT_METHODS, { error: "Pilih metode pembayaran." }),
  reference: optionalText(100, "Referensi"),
  notes: optionalText(1000, "Catatan"),
  /** "auto" splits oldest first on the server; "manual" uses `allocations`. */
  allocationMode: z.enum(["auto", "manual"]),
  allocations: jsonField(z.array(allocationLine).max(500), "Alokasi tidak valid."),
});
export type PaymentInput = z.infer<typeof paymentSchema>;

export function paymentFormValues(formData: FormData) {
  return {
    customerId: String(formData.get("customerId") ?? ""),
    paymentDate: String(formData.get("paymentDate") ?? ""),
    amount: String(formData.get("amount") ?? ""),
    method: String(formData.get("method") ?? ""),
    reference: String(formData.get("reference") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    allocationMode: formData.get("allocationMode") === "manual" ? "manual" : "auto",
    allocations: String(formData.get("allocations") ?? "[]"),
  };
}
