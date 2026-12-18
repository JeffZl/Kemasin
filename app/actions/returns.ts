"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { completeReturn, createReturn, rejectReturn } from "@/lib/returns";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import { returnFormValues, returnSchema } from "@/lib/validators/return";

function refresh(id?: string) {
  revalidatePath("/retur");
  if (id) revalidatePath(`/retur/${id}`);
  for (const path of ["/stok", "/produk", "/invoice", "/customer", "/penjualan", "/pembelian"]) {
    revalidatePath(path, "layout");
  }
  revalidatePath("/piutang");
}

/** Returns to a supplier also need access to purchasing, where their POs live. */
async function checkSourceAccess(role: Parameters<typeof hasPermission>[0], type: string) {
  if (type === "supplier" && !(await hasPermission(role, "pembelian", "view"))) {
    throw new ActionError("Anda tidak memiliki akses untuk retur ke supplier.");
  }
}

export async function createReturnAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = returnSchema.safeParse(returnFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("retur", "create");
    await checkSourceAccess(user.role, parsed.data.type);
    ({ id } = await db.$transaction(async (tx) => createReturn(tx, parsed.data, user)));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh();
  redirect(`/retur/${id}`);
}

export async function returnStepAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const step = formData.get("step");
  if (!parsed.success || (step !== "complete" && step !== "reject")) {
    return { status: "error", message: "Permintaan tidak valid." };
  }
  const { id } = parsed.data;
  const reason =
    String(formData.get("reason") ?? "")
      .trim()
      .slice(0, 300) || null;

  return runAction(async () => {
    const user = await authorize("retur", "edit");
    await db.$transaction(
      async (tx) => {
        if (step === "complete") await completeReturn(tx, id, user);
        else await rejectReturn(tx, id, user, reason);
      },
      { timeout: 20_000 },
    );
    refresh(id);
    return {
      status: "success",
      message: step === "complete" ? "Retur selesai diproses." : "Retur ditolak.",
    };
  });
}
