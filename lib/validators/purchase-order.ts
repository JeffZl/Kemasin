import { z } from "zod";
import { decimalString, jsonField, optionalText } from "./common";
import { isoDateSchema, linesField } from "./sales-order";

export const purchaseLineSchema = z.object({
  productId: z.uuid("Pilih produk."),
  quantity: decimalString({ label: "Jumlah", scale: 3, max: 1e9, exclusiveMin: true }),
  unitPrice: decimalString({ label: "Harga", scale: 2, max: 1e12 }),
});

const optionalDate = z
  .string()
  .trim()
  .transform((v) => v || null)
  .pipe(isoDateSchema.nullable());

export const purchaseOrderSchema = z
  .object({
    supplierId: z.uuid("Pilih supplier."),
    warehouseId: z.uuid("Pilih gudang tujuan."),
    orderDate: isoDateSchema,
    expectedDate: optionalDate,
    includeTax: z.boolean(),
    notes: optionalText(1000, "Catatan"),
    items: linesField(purchaseLineSchema),
  })
  .refine((v) => !v.expectedDate || v.expectedDate >= v.orderDate, {
    path: ["expectedDate"],
    message: "Perkiraan tiba tidak boleh sebelum tanggal PO.",
  });

export const updatePurchaseOrderSchema = purchaseOrderSchema.and(z.object({ id: z.uuid() }));
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;

export function purchaseOrderFormValues(formData: FormData) {
  return {
    supplierId: String(formData.get("supplierId") ?? ""),
    warehouseId: String(formData.get("warehouseId") ?? ""),
    orderDate: String(formData.get("orderDate") ?? ""),
    expectedDate: String(formData.get("expectedDate") ?? ""),
    includeTax: formData.get("includeTax") === "on",
    notes: String(formData.get("notes") ?? ""),
    items: String(formData.get("items") ?? "[]"),
  };
}

export const receiptLineSchema = z.object({
  itemId: z.uuid(),
  quantity: z.union([
    z.literal("").transform(() => "0"),
    decimalString({ label: "Jumlah diterima", scale: 3, max: 1e9 }),
  ]),
});

export const goodsReceiptSchema = z.object({
  purchaseOrderId: z.uuid(),
  receivedDate: isoDateSchema,
  notes: optionalText(1000, "Catatan"),
  items: jsonField(z.array(receiptLineSchema).min(1).max(100), "Baris penerimaan tidak valid."),
});

export function goodsReceiptFormValues(formData: FormData) {
  return {
    purchaseOrderId: String(formData.get("purchaseOrderId") ?? ""),
    receivedDate: String(formData.get("receivedDate") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    items: String(formData.get("items") ?? "[]"),
  };
}
