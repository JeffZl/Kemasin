"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextMasterCode } from "@/lib/master-code";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import {
  supplierFormValues,
  supplierSchema,
  updateSupplierSchema,
} from "@/lib/validators/supplier";

export async function createSupplierAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = supplierSchema.safeParse(supplierFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    await authorize("supplier", "create");
    ({ id } = await db.$transaction(async (tx) =>
      tx.supplier.create({
        data: { code: await nextMasterCode(tx, "supplier"), ...parsed.data },
        select: { id: true },
      }),
    ));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/supplier");
  redirect(`/supplier/${id}`);
}

export async function updateSupplierAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateSupplierSchema.safeParse({
    ...supplierFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("supplier", "edit");
    const { count } = await db.supplier.updateMany({ where: { id }, data });
    if (count === 0) throw new ActionError("Supplier tidak ditemukan.");
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/supplier");
  revalidatePath(`/supplier/${id}`);
  redirect(`/supplier/${id}`);
}

/** "Delete" for suppliers: PO history stays, they leave the choice lists. */
export async function setSupplierActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Supplier tidak valid." };
  const active = formData.get("active") === "true";

  return runAction(async () => {
    await authorize("supplier", "delete");
    const { count } = await db.supplier.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Supplier tidak ditemukan.");
    revalidatePath("/supplier");
    revalidatePath(`/supplier/${parsed.data.id}`);
    return {
      status: "success",
      message: active ? "Supplier diaktifkan kembali." : "Supplier dinonaktifkan.",
    };
  });
}
