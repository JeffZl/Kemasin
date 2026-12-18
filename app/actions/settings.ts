"use server";

import { revalidatePath, updateTag } from "next/cache";
import type { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { AuthorizationError, PERMISSIONS_TAG, authorize, getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeMatrix } from "@/lib/permission-matrix";
import { runAction } from "@/lib/run-action";
import type { SettingKey } from "@/lib/settings-schemas";
import {
  accountFormSchema,
  companyFormSchema,
  generalFormSchema,
  notificationFormSchema,
  taxFormSchema,
} from "@/lib/validators/settings";

async function saveSetting(key: SettingKey, value: Prisma.InputJsonValue) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/** Validates, checks pengaturan:edit and stores one settings row. */
async function saveForm<S extends z.ZodType>(
  key: SettingKey,
  schema: S,
  values: unknown,
  check?: (data: z.infer<S>) => Promise<void>,
): Promise<ActionState> {
  const parsed = schema.safeParse(values);
  if (!parsed.success) return validationError(parsed.error);
  return runAction(async () => {
    await authorize("pengaturan", "edit");
    await check?.(parsed.data);
    await saveSetting(key, parsed.data as Prisma.InputJsonValue);
    revalidatePath("/", "layout");
    return { status: "success", message: "Pengaturan disimpan." };
  });
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "");

export async function saveCompanySettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return saveForm("company", companyFormSchema, {
    name: text(formData, "name"),
    address: text(formData, "address"),
    phone: text(formData, "phone"),
    email: text(formData, "email"),
    npwp: text(formData, "npwp"),
  });
}

export async function saveTaxSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return saveForm("tax", taxFormSchema, {
    ppnRate: text(formData, "ppnRate"),
    includeTaxByDefault: formData.get("includeTaxByDefault") === "on",
  });
}

export async function saveGeneralSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return saveForm(
    "general",
    generalFormSchema,
    {
      defaultWarehouseId: text(formData, "defaultWarehouseId"),
      defaultPaymentTermDays: text(formData, "defaultPaymentTermDays"),
    },
    async (data) => {
      if (!data.defaultWarehouseId) return;
      const warehouse = await db.warehouse.findUnique({
        where: { id: data.defaultWarehouseId },
        select: { isActive: true },
      });
      if (!warehouse?.isActive) throw new ActionError("Gudang tidak aktif. Pilih gudang lain.");
    },
  );
}

export async function saveNotificationSettingsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return saveForm("notifications", notificationFormSchema, {
    lowStock: formData.get("lowStock") === "on",
    overdueInvoices: formData.get("overdueInvoices") === "on",
    dueSoonDays: text(formData, "dueSoonDays"),
  });
}

/**
 * Replaces the whole permission grid. Only the owner may do this, and the owner's own
 * rights are always kept in full, so nobody can lock the business out.
 */
export async function savePermissionsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const keys = [...formData.keys()].filter((k) => k.split(":").length === 3);
  return runAction(async () => {
    const user = await authorize("pengaturan", "edit");
    if (user.role !== "owner") {
      throw new AuthorizationError("Hanya owner yang bisa mengubah hak akses.");
    }
    const rows = normalizeMatrix(keys);
    await db.$transaction([
      db.rolePermission.deleteMany(),
      db.rolePermission.createMany({ data: rows }),
    ]);
    updateTag(PERMISSIONS_TAG);
    return {
      status: "success",
      message: "Hak akses disimpan. Berlaku langsung untuk semua staff.",
    };
  });
}

/** Any signed-in staff member may change their own name and phone. */
export async function updateAccountAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = accountFormSchema.safeParse({
    fullName: text(formData, "fullName"),
    phone: text(formData, "phone"),
  });
  if (!parsed.success) return validationError(parsed.error);
  return runAction(async () => {
    const session = await getSession();
    if (session.status !== "ok") {
      throw new AuthorizationError("Sesi Anda berakhir. Silakan masuk kembali.");
    }
    await db.profile.update({ where: { id: session.user.id }, data: parsed.data });
    revalidatePath("/", "layout");
    return { status: "success", message: "Profil disimpan." };
  });
}
