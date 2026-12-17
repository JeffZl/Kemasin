import { z } from "zod";
import { SEGMENTS } from "@/lib/customer";
import { decimalString, optionalText } from "./common";

export const phoneSchema = z
  .string()
  .trim()
  .max(20, "Nomor telepon terlalu panjang.")
  .regex(/^[0-9+\-\s]*$/, "Nomor telepon hanya boleh angka, spasi, + dan -.")
  .transform((v) => v || null);

export const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.union([z.literal(""), z.email("Masukkan email yang valid.")]))
  .transform((v) => v || null);

/** NPWP: 15 digits (classic) or 16 (NIK-based); separators are dropped. */
export const npwpSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s.\-]/g, ""))
  .refine((v) => v === "" || /^\d{15,16}$/.test(v), "NPWP harus 15 atau 16 digit angka.")
  .transform((v) => v || null);

export const paymentTermSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, "Termin harus bilangan bulat (hari).")
  .transform(Number)
  .refine((n) => n <= 365, "Termin maksimal 365 hari.");

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(150, "Nama maksimal 150 karakter."),
  segment: z.enum(SEGMENTS, { error: "Pilih segmen." }),
  contactName: optionalText(100, "Nama kontak"),
  phone: phoneSchema,
  email: optionalEmail,
  address: optionalText(500, "Alamat"),
  city: optionalText(100, "Kota"),
  npwp: npwpSchema,
  creditLimit: decimalString({ label: "Limit kredit", scale: 2, max: 1e12 }),
  paymentTermDays: paymentTermSchema,
  salesId: z.union([z.literal("").transform(() => null), z.uuid("Pilih sales.")]),
  notes: optionalText(1000, "Catatan"),
});

export const updateCustomerSchema = customerSchema.extend({ id: z.uuid() });
export type CustomerInput = z.infer<typeof customerSchema>;

export const CUSTOMER_FIELDS = [
  "name",
  "segment",
  "contactName",
  "phone",
  "email",
  "address",
  "city",
  "npwp",
  "creditLimit",
  "paymentTermDays",
  "salesId",
  "notes",
] as const;
export type CustomerFormValues = Record<(typeof CUSTOMER_FIELDS)[number], string>;

export function customerFormValues(formData: FormData): CustomerFormValues {
  return Object.fromEntries(
    CUSTOMER_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  ) as CustomerFormValues;
}
