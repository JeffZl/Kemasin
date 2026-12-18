import { z } from "zod";
import { DEFAULT_PPN_RATE } from "@/lib/tax";

/**
 * Stored shape of each settings row, read leniently: a missing or bad field falls back
 * to its default, so an old row never breaks a page.
 */
export const taxSettingSchema = z.object({
  ppnRate: z.number().min(0).max(100).catch(DEFAULT_PPN_RATE),
  includeTaxByDefault: z.boolean().catch(true),
});

export const companySettingSchema = z.object({
  name: z.string().catch("SJP Distributor Plastik"),
  address: z.string().catch(""),
  phone: z.string().catch(""),
  email: z.string().catch(""),
  npwp: z.string().catch(""),
});

export const generalSettingSchema = z.object({
  /** Preselected in SO, PO and preorder forms. */
  defaultWarehouseId: z.string().nullable().catch(null),
  /** Filled in for new customers. */
  defaultPaymentTermDays: z.number().int().min(0).max(365).catch(0),
});

export const notificationSettingSchema = z.object({
  lowStock: z.boolean().catch(true),
  overdueInvoices: z.boolean().catch(true),
  /** Remind this many days before an invoice is due; 0 means only once overdue. */
  dueSoonDays: z.number().int().min(0).max(30).catch(3),
});

export type TaxSettings = z.infer<typeof taxSettingSchema>;
export type CompanySettings = z.infer<typeof companySettingSchema>;
export type GeneralSettings = z.infer<typeof generalSettingSchema>;
export type NotificationSettings = z.infer<typeof notificationSettingSchema>;

export const SETTINGS = {
  tax: taxSettingSchema,
  company: companySettingSchema,
  general: generalSettingSchema,
  notifications: notificationSettingSchema,
} as const;
export type SettingKey = keyof typeof SETTINGS;
