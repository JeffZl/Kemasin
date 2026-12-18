import "server-only";
import type { z } from "zod";
import { db } from "@/lib/db";
import {
  type CompanySettings,
  type GeneralSettings,
  type NotificationSettings,
  SETTINGS,
  type SettingKey,
  type TaxSettings,
} from "@/lib/settings-schemas";

export type { CompanySettings, GeneralSettings, NotificationSettings, TaxSettings };

/** One settings row, every field defaulted when missing. */
export async function getSetting<K extends SettingKey>(
  key: K,
): Promise<z.infer<(typeof SETTINGS)[K]>> {
  const row = await db.setting.findUnique({ where: { key } });
  return SETTINGS[key].parse(row?.value ?? {}) as z.infer<(typeof SETTINGS)[K]>;
}

/** PPN settings. Falls back to 11% with PPN on. */
export const getTaxSettings = () => getSetting("tax");
export const getCompanySettings = () => getSetting("company");
export const getGeneralSettings = () => getSetting("general");
export const getNotificationSettings = () => getSetting("notifications");
