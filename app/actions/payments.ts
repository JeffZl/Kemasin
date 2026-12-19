"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { deletePayment, recordPayment } from "@/lib/payments";
import { runAction } from "@/lib/run-action";
import { formFile, removeFiles, storeFile } from "@/lib/storage";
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

  const proof = formFile(formData, "proof");

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("pembayaran", "create");
    const save = (proofPath: string | null) =>
      db.$transaction((tx) => recordPayment(tx, parsed.data, user, proofPath), {
        timeout: 20_000,
      });
    if (proof) {
      await storeFile("paymentProof", proof, async (path) => {
        ({ id } = await save(path));
        return null;
      });
    } else {
      ({ id } = await save(null));
    }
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
    const proofPath = await db.$transaction((tx) => deletePayment(tx, parsed.data.id));
    await removeFiles("paymentProof", [proofPath]);
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh();
  redirect("/pembayaran?dihapus=1");
}

/** Sets the payment's proof to `path` (or none) and returns the path it had. */
function swapProof(id: string, path: string | null) {
  return db.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ proofPath: string | null }[]>`
      SELECT "proofPath" FROM "payments" WHERE "id" = ${id}::uuid FOR UPDATE`;
    if (!row) throw new ActionError("Pembayaran tidak ditemukan.");
    await tx.payment.update({ where: { id }, data: { proofPath: path } });
    return row.proofPath;
  });
}

export async function setPaymentProofAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Permintaan tidak valid." };
  const file = formFile(formData, "proof");
  if (!file) return { status: "error", message: "Pilih file bukti terlebih dahulu." };
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("pembayaran", "edit");
    await storeFile("paymentProof", file, (path) => swapProof(id, path));
    return { status: "success", message: "Bukti pembayaran disimpan." };
  });
  if (result.status === "success") {
    revalidatePath(`/pembayaran/${id}`);
    revalidatePath("/pembayaran");
  }
  return result;
}

export async function removePaymentProofAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Permintaan tidak valid." };
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("pembayaran", "edit");
    await removeFiles("paymentProof", [await swapProof(id, null)]);
    return { status: "success", message: "Bukti pembayaran dihapus." };
  });
  if (result.status === "success") {
    revalidatePath(`/pembayaran/${id}`);
    revalidatePath("/pembayaran");
  }
  return result;
}
