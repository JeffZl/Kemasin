"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, type ActionState, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { runAction } from "@/lib/run-action";
import { productFieldSchema, updateProductFieldSchema } from "@/lib/validators/product-field";

const idSchema = z.object({ id: z.uuid() });

function refresh() {
  revalidatePath("/produk/kolom");
  revalidatePath("/produk");
}

const fields = (formData: FormData) => ({
  name: formData.get("name") ?? "",
  options: formData.get("options") ?? "",
  suffix: formData.get("suffix") ?? "",
  required: formData.get("required"),
  categoryId: formData.get("categoryId") ?? "",
});

/**
 * Two fields with the same name may not apply to the same product: an all-category field
 * clashes with every field of that name, a category field with all-category ones and
 * those of its own category.
 */
async function assertNameFree(name: string, categoryId: string | null, exceptId?: string) {
  const clash = await db.productField.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(exceptId && { id: { not: exceptId } }),
      ...(categoryId && { OR: [{ categoryId: null }, { categoryId }] }),
    },
    select: { id: true },
  });
  if (clash) throw new ActionError(`Kolom "${name}" sudah ada untuk produk yang sama.`);
}

async function assertCategory(categoryId: string | null) {
  if (!categoryId) return;
  const found = await db.category.count({ where: { id: categoryId } });
  if (found === 0) throw new ActionError("Kategori tidak ditemukan. Muat ulang halaman.");
}

export async function createProductFieldAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = productFieldSchema.safeParse({ ...fields(formData), type: formData.get("type") });
  if (!parsed.success) return validationError(parsed.error);
  return runAction(async () => {
    await authorize("produk", "edit");
    await assertCategory(parsed.data.categoryId);
    await assertNameFree(parsed.data.name, parsed.data.categoryId);
    const last = await db.productField.aggregate({ _max: { sortOrder: true } });
    await db.productField.create({
      data: { ...parsed.data, sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
    refresh();
    return { status: "success", message: `Kolom "${parsed.data.name}" ditambahkan.` };
  });
}

export async function updateProductFieldAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { status: "error", message: "Kolom tidak valid." };
  const current = await db.productField.findUnique({
    where: { id: id.data.id },
    select: { type: true },
  });
  if (!current) return { status: "error", message: "Kolom tidak ditemukan." };
  const parsed = updateProductFieldSchema.safeParse({
    ...fields(formData),
    id: id.data.id,
    type: current.type,
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id: fieldId, name, options, suffix, required, categoryId } = parsed.data;
  const data = { name, options, suffix, required, categoryId };
  return runAction(async () => {
    await authorize("produk", "edit");
    await assertCategory(data.categoryId);
    await assertNameFree(data.name, data.categoryId, fieldId);
    await db.productField.update({ where: { id: fieldId }, data });
    refresh();
    return { status: "success", message: "Kolom disimpan." };
  });
}

/** Swaps the field with its neighbour in the form order. */
export async function moveProductFieldAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const direction = formData.get("direction") === "up" ? "up" : "down";
  if (!parsed.success) return { status: "error", message: "Kolom tidak valid." };
  return runAction(async () => {
    await authorize("produk", "edit");
    await db.$transaction(async (tx) => {
      const all = await tx.productField.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true },
      });
      const i = all.findIndex((f) => f.id === parsed.data.id);
      const j = direction === "up" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= all.length) return;
      [all[i], all[j]] = [all[j], all[i]];
      for (const [index, f] of all.entries()) {
        await tx.productField.update({ where: { id: f.id }, data: { sortOrder: index + 1 } });
      }
    });
    refresh();
    return { status: "success" };
  });
}

/** An inactive field is hidden everywhere, but products keep its values. */
export async function setProductFieldActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Kolom tidak valid." };
  const active = formData.get("active") === "true";
  return runAction(async () => {
    await authorize("produk", "edit");
    const { count } = await db.productField.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Kolom tidak ditemukan.");
    refresh();
    return { status: "success", message: active ? "Kolom diaktifkan." : "Kolom dinonaktifkan." };
  });
}

/** Only fields no product has a value for can be deleted; otherwise deactivate them. */
export async function deleteProductFieldAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Kolom tidak valid." };
  return runAction(async () => {
    await authorize("produk", "delete");
    const [{ used }] = await db.$queryRaw<{ used: number }[]>`
      SELECT COUNT(*)::int AS used FROM "products"
      WHERE jsonb_exists("attributes", ${parsed.data.id})`;
    if (used > 0) throw new ActionError("Kolom ini sudah diisi di produk. Nonaktifkan saja.");
    const { count } = await db.productField.deleteMany({ where: { id: parsed.data.id } });
    if (count === 0) throw new ActionError("Kolom tidak ditemukan.");
    refresh();
    return { status: "success", message: "Kolom dihapus." };
  });
}
