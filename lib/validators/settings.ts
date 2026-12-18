import { z } from "zod";
import { optionalText } from "./common";
import { phoneSchema } from "./staff";

const emptyToString = (schema: z.ZodType<string | null>) => schema.transform((v) => v ?? "");

/** NPWP: 15 digits (old format) or 16 (NIK-based, since 2024). Stored as digits only. */
const npwp = z
  .string()
  .trim()
  .transform((v) => v.replace(/[.\-\s]/g, ""))
  .refine((v) => v === "" || /^\d{15,16}$/.test(v), "NPWP harus 15 atau 16 digit.");

export const companyFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(150, "Nama perusahaan maksimal 150 karakter."),
  address: emptyToString(optionalText(300, "Alamat")),
  phone: emptyToString(phoneSchema),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || z.email().safeParse(v).success, "Format email tidak valid."),
  npwp,
});

const intField = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} harus bilangan bulat.`)
    .transform(Number)
    .pipe(z.number().min(min, `${label} minimal ${min}.`).max(max, `${label} maksimal ${max}.`));

export const taxFormSchema = z.object({
  ppnRate: z
    .string()
    .trim()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "Tarif PPN harus angka, mis. 11 atau 12.")
    .transform(Number)
    .pipe(z.number().max(100, "Tarif PPN maksimal 100%.")),
  includeTaxByDefault: z.boolean(),
});

export const generalFormSchema = z.object({
  defaultWarehouseId: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.uuid("Pilih gudang.").nullable()),
  defaultPaymentTermDays: intField("Termin", 0, 365),
});

export const notificationFormSchema = z.object({
  lowStock: z.boolean(),
  overdueInvoices: z.boolean(),
  dueSoonDays: intField("Hari pengingat", 0, 30),
});

export const accountFormSchema = z.object({
  fullName: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100, "Nama terlalu panjang."),
  phone: phoneSchema,
});
