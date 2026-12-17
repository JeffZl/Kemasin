import { z } from "zod";
import { optionalText } from "./common";
import { npwpSchema, optionalEmail, paymentTermSchema, phoneSchema } from "./customer";

export const supplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(150, "Nama maksimal 150 karakter."),
  contactName: optionalText(100, "Nama kontak"),
  phone: phoneSchema,
  email: optionalEmail,
  address: optionalText(500, "Alamat"),
  city: optionalText(100, "Kota"),
  npwp: npwpSchema,
  paymentTermDays: paymentTermSchema,
  notes: optionalText(1000, "Catatan"),
});

export const updateSupplierSchema = supplierSchema.extend({ id: z.uuid() });

export const SUPPLIER_FIELDS = [
  "name",
  "contactName",
  "phone",
  "email",
  "address",
  "city",
  "npwp",
  "paymentTermDays",
  "notes",
] as const;
export type SupplierFormValues = Record<(typeof SUPPLIER_FIELDS)[number], string>;

export function supplierFormValues(formData: FormData): SupplierFormValues {
  return Object.fromEntries(
    SUPPLIER_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  ) as SupplierFormValues;
}
