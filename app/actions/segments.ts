"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, type ActionState, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { runAction } from "@/lib/run-action";
import { segmentSchema, updateSegmentSchema } from "@/lib/validators/segment";

const idSchema = z.object({ id: z.uuid() });

function refresh() {
  revalidatePath("/customer/segmen");
  revalidatePath("/customer");
}

async function assertNameFree(name: string, exceptId?: string) {
  const existing = await db.customerSegment.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(exceptId && { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  if (existing) throw new ActionError(`Segmen "${name}" sudah ada.`);
}

const fields = (formData: FormData) => ({
  name: formData.get("name") ?? "",
  color: formData.get("color") ?? "",
});

export async function createSegmentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = segmentSchema.safeParse(fields(formData));
  if (!parsed.success) return validationError(parsed.error);
  return runAction(async () => {
    await authorize("customer", "edit");
    await assertNameFree(parsed.data.name);
    const last = await db.customerSegment.aggregate({ _max: { sortOrder: true } });
    await db.customerSegment.create({
      data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
    refresh();
    return { status: "success", message: `Segmen "${parsed.data.name}" ditambahkan.` };
  });
}

export async function updateSegmentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateSegmentSchema.safeParse({ id: formData.get("id"), ...fields(formData) });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;
  return runAction(async () => {
    await authorize("customer", "edit");
    await assertNameFree(data.name, id);
    const { count } = await db.customerSegment.updateMany({ where: { id }, data });
    if (count === 0) throw new ActionError("Segmen tidak ditemukan.");
    refresh();
    return { status: "success", message: "Segmen disimpan." };
  });
}

/** Swaps the segment with its neighbour in the tab order. */
export async function moveSegmentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const direction = formData.get("direction") === "up" ? "up" : "down";
  if (!parsed.success) return { status: "error", message: "Segmen tidak valid." };
  return runAction(async () => {
    await authorize("customer", "edit");
    await db.$transaction(async (tx) => {
      const all = await tx.customerSegment.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true },
      });
      const i = all.findIndex((s) => s.id === parsed.data.id);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= all.length) return;
      [all[i], all[j]] = [all[j], all[i]];
      // Renumber everything so the order stays clean after edits.
      for (const [index, s] of all.entries()) {
        await tx.customerSegment.update({ where: { id: s.id }, data: { sortOrder: index + 1 } });
      }
    });
    refresh();
    return { status: "success" };
  });
}

/** Inactive segments stay on their customers but can't be picked for new ones. */
export async function setSegmentActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Segmen tidak valid." };
  const active = formData.get("active") === "true";
  return runAction(async () => {
    await authorize("customer", "edit");
    const { count } = await db.customerSegment.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Segmen tidak ditemukan.");
    refresh();
    return { status: "success", message: active ? "Segmen diaktifkan." : "Segmen dinonaktifkan." };
  });
}

/** Only segments without customers can be deleted; otherwise deactivate them. */
export async function deleteSegmentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Segmen tidak valid." };
  return runAction(async () => {
    await authorize("customer", "delete");
    const used = await db.customer.count({ where: { segmentId: parsed.data.id } });
    if (used > 0) throw new ActionError("Segmen masih dipakai customer. Nonaktifkan saja.");
    const { count } = await db.customerSegment.deleteMany({ where: { id: parsed.data.id } });
    if (count === 0) throw new ActionError("Segmen tidak ditemukan.");
    refresh();
    return { status: "success", message: "Segmen dihapus." };
  });
}
