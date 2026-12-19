"use server";

import { revalidatePath } from "next/cache";
import { type ActionState, ActionError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { runAction } from "@/lib/run-action";
import { formFile, removeFiles, storeFile } from "@/lib/storage";
import { idSchema } from "@/lib/validators/product";

/** Sets the product's photo to `path` (or none) and returns the path it had. */
function swapPhoto(id: string, path: string | null) {
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ photoPath: string | null }[]>`
      SELECT "photoPath" FROM "products" WHERE "id" = ${id}::uuid FOR UPDATE`;
    if (!row) throw new ActionError("Produk tidak ditemukan.");
    await tx.product.update({ where: { id }, data: { photoPath: path } });
    return row.photoPath;
  });
}

function refresh(id: string) {
  revalidatePath("/produk");
  revalidatePath(`/produk/${id}`);
}

export async function setProductPhotoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Permintaan tidak valid." };
  const file = formFile(formData, "photo");
  if (!file) return { status: "error", message: "Pilih foto terlebih dahulu." };
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("produk", "edit");
    await storeFile("productPhoto", file, (path) => swapPhoto(id, path), id);
    return { status: "success", message: "Foto disimpan." };
  });
  if (result.status === "success") refresh(id);
  return result;
}

export async function removeProductPhotoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Permintaan tidak valid." };
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("produk", "edit");
    await removeFiles("productPhoto", [await swapPhoto(id, null)]);
    return { status: "success", message: "Foto dihapus." };
  });
  if (result.status === "success") refresh(id);
  return result;
}
