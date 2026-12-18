"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { deletePayment, recordPayment } from "@/lib/payments";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import { paymentFormValues, paymentSchema } from "@/lib/validators/payment";

function refresh() {
  revalidatePath("/pembayaran", "layout");
  revalidatePath("/invoice", "layout");
  revalidatePath("/piutang");
  revalidatePath("/customer", "layout");
  revalidatePath("/penjualan", "layout");
}

export async function recordPaymentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = paymentSchema.safeParse(paymentFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("pembayaran", "create");
    ({ id } = await db.$transaction((tx) => recordPayment(tx, parsed.data, user), {
      timeout: 20_000,
    }));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh();
  redirect(`/pembayaran/${id}`);
}

export async function deletePaymentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Permintaan tidak valid." };

  const result = await runAction<undefined>(async () => {
    await authorize("pembayaran", "delete");
    await db.$transaction((tx) => deletePayment(tx, parsed.data.id));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh();
  redirect("/pembayaran?dihapus=1");
}
