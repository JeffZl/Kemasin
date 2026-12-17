import { z } from "zod";
import { decimalString, jsonField, optionalText } from "./common";

export const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pilih tanggal.")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00Z`).getTime()), "Tanggal tidak valid.");

export const orderLineSchema = z.object({
  productId: z.uuid("Pilih produk."),
  quantity: decimalString({ label: "Jumlah", scale: 3, max: 1e9, exclusiveMin: true }),
  unitPrice: decimalString({ label: "Harga", scale: 2, max: 1e12 }),
  discount: z.union([
    z.literal("").transform(() => "0"),
    decimalString({ label: "Diskon", scale: 2, max: 1e12 }),
  ]),
});

/**
 * Lines arrive as a JSON string in one hidden field: 1–100 lines, each product once.
 * Shared by sales orders, purchase orders and preorders.
 */
export function linesField<T extends z.ZodType<{ productId: string }>>(line: T) {
  return jsonField(
    z
      .array(line)
      .min(1, "Tambahkan minimal satu produk.")
      .max(100, "Maksimal 100 baris.")
      .superRefine((lines, ctx) => {
        const seen = new Set<string>();
        lines.forEach((l, i) => {
          if (seen.has(l.productId)) {
            ctx.addIssue({
              code: "custom",
              path: [i, "productId"],
              message: "Produk sudah ada di baris lain.",
            });
          }
          seen.add(l.productId);
        });
      }),
    "Baris produk tidak valid.",
  );
}

export const salesOrderSchema = z.object({
  customerId: z.uuid("Pilih customer."),
  warehouseId: z.uuid("Pilih gudang."),
  orderDate: isoDateSchema,
  includeTax: z.boolean(),
  discountAmount: z.union([
    z.literal("").transform(() => "0"),
    decimalString({ label: "Diskon", scale: 2, max: 1e12 }),
  ]),
  notes: optionalText(1000, "Catatan"),
  items: linesField(orderLineSchema),
});

export const updateSalesOrderSchema = salesOrderSchema.extend({ id: z.uuid() });
export type SalesOrderInput = z.infer<typeof salesOrderSchema>;

export function salesOrderFormValues(formData: FormData) {
  return {
    customerId: String(formData.get("customerId") ?? ""),
    warehouseId: String(formData.get("warehouseId") ?? ""),
    orderDate: String(formData.get("orderDate") ?? ""),
    includeTax: formData.get("includeTax") === "on",
    discountAmount: String(formData.get("discountAmount") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    items: String(formData.get("items") ?? "[]"),
  };
}
