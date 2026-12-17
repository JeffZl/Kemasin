import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { DEFAULT_PPN_RATE } from "@/lib/tax";

const taxSettingSchema = z.object({
  ppnRate: z.number().min(0).max(100).catch(DEFAULT_PPN_RATE),
  includeTaxByDefault: z.boolean().catch(true),
});

export type TaxSettings = z.infer<typeof taxSettingSchema>;

/** PPN settings (editable in Pengaturan, Phase 6). Falls back to 11% with PPN on. */
export async function getTaxSettings(): Promise<TaxSettings> {
  const row = await db.setting.findUnique({ where: { key: "tax" } });
  const parsed = taxSettingSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : { ppnRate: DEFAULT_PPN_RATE, includeTaxByDefault: true };
}
