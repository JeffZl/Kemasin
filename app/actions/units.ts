"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, type ActionState, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { runAction } from "@/lib/run-action";
import { unitSchema, updateUnitSchema } from "@/lib/validators/unit";

const idSchema = z.object({ id: z.uuid() });

function refresh() {
  revalidatePath("/produk/satuan");
  revalidatePath("/produk");
}

async function assertNameFree(name: string, exceptId?: string) {
  const existing = await db.unit.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(exceptId && { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  if (existing) throw new ActionError(`Satuan "${name}" sudah ada.`);
}

const fields = (formData: FormData) => ({
  name: formData.get("name") ?? "",
  allowsFraction: formData.get("allowsFraction"),
});

export async function createUnitAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = unitSchema.safeParse(fields(formData));
  if (!parsed.success) return validationError(parsed.error);
  return runAction(async () => {
    await authorize("produk", "edit");
    await assertNameFree(parsed.data.name);
    await db.unit.create({ data: parsed.data });
    refresh();
    return { status: "success", message: `Satuan "${parsed.data.name}" ditambahkan.` };
  });
}

export async function updateUnitAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateUnitSchema.safeParse({ id: formData.get("id"), ...fields(formData) });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;
  return runAction(async () => {
    await authorize("produk", "edit");
    await assertNameFree(data.name, id);
    const { count } = await db.unit.updateMany({ where: { id }, data });
    if (count === 0) throw new ActionError("Satuan tidak ditemukan.");
    refresh();
    return { status: "success", message: "Satuan disimpan." };
  });
}

/** Inactive units stay on their products but can't be picked for new ones. */
export async function setUnitActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Satuan tidak valid." };
  const active = formData.get("active") === "true";
  return runAction(async () => {
    await authorize("produk", "edit");
    const { count } = await db.unit.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Satuan tidak ditemukan.");
    refresh();
    return { status: "success", message: active ? "Satuan diaktifkan." : "Satuan dinonaktifkan." };
  });
}

/** Only units no product uses can be deleted; otherwise deactivate them. */
export async function deleteUnitAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Satuan tidak valid." };
  return runAction(async () => {
    await authorize("produk", "delete");
    const used = await db.product.count({ where: { unitId: parsed.data.id } });
    if (used > 0) throw new ActionError("Satuan masih dipakai produk. Nonaktifkan saja.");
    const { count } = await db.unit.deleteMany({ where: { id: parsed.data.id } });
    if (count === 0) throw new ActionError("Satuan tidak ditemukan.");
    refresh();
    return { status: "success", message: "Satuan dihapus." };
  });
}
