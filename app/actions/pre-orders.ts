"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { type CurrentUser, authorize } from "@/lib/auth";
import { buildOrder } from "@/lib/build-order";
import { db } from "@/lib/db";
import { toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { checkDownPayment, isEditable } from "@/lib/pre-order-rules";
import {
  allocatePreOrder,
  cancelPreOrder,
  confirmPreOrder,
  convertPreOrder,
  lockPreOrder,
} from "@/lib/pre-orders";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import {
  type PreOrderInput,
  downPaymentSchema,
  preOrderFormValues,
  preOrderSchema,
  updatePreOrderSchema,
} from "@/lib/validators/pre-order";

async function buildPreOrder(input: PreOrderInput, user: CurrentUser) {
  const order = await buildOrder(input, user);
  const dpError = checkDownPayment(input.downPayment, order.header.total);
  if (dpError) throw new ActionError(dpError);
  return {
    header: {
      ...order.header,
      eta: input.eta ? toDateColumn(input.eta) : null,
      downPayment: input.downPayment,
    },
    items: order.items,
  };
}

function refresh(id?: string, stock = false) {
  revalidatePath("/preorder");
  if (id) revalidatePath(`/preorder/${id}`);
  revalidatePath("/customer", "layout");
  if (stock) {
    revalidatePath("/stok", "layout");
    revalidatePath("/produk", "layout");
    revalidatePath("/penjualan", "layout");
    revalidatePath("/pembayaran", "layout");
    revalidatePath("/pengiriman/baru");
  }
}

export async function createPreOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = preOrderSchema.safeParse(preOrderFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("preorder", "create");
    const order = await buildPreOrder(parsed.data, user);
    ({ id } = await db.$transaction(async (tx) =>
      tx.preOrder.create({
        data: {
          ...order.header,
          number: await nextDocumentNumber(tx, "pre_order", order.header.orderDate),
          createdById: user.id,
          items: { create: order.items },
        },
        select: { id: true },
      }),
    ));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh();
  redirect(`/preorder/${id}`);
}

export async function updatePreOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updatePreOrderSchema.safeParse({
    ...preOrderFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    const user = await authorize("preorder", "edit");
    const order = await buildPreOrder(parsed.data, user);
    await db.$transaction(async (tx) => {
      const { status } = await lockPreOrder(tx, id);
      if (!isEditable(status)) throw new ActionError("Hanya preorder draft yang bisa diubah.");
      await tx.preOrderItem.deleteMany({ where: { preOrderId: id } });
      await tx.preOrder.update({
        where: { id },
        data: { ...order.header, items: { create: order.items } },
      });
    });
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh(id);
  redirect(`/preorder/${id}`);
}

const STEPS = ["confirm", "allocate", "convert", "cancel"] as const;

/** One action for all steps; the step comes from a hidden field. */
export async function preOrderStepAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const step = STEPS.find((s) => s === formData.get("step"));
  if (!parsed.success || !step) return { status: "error", message: "Permintaan tidak valid." };
  const { id } = parsed.data;

  let dp = null;
  if (step === "confirm" && formData.get("hasDownPayment") === "true") {
    const dpParsed = downPaymentSchema.safeParse({
      paymentDate: formData.get("paymentDate") ?? "",
      method: formData.get("method") ?? "",
      reference: formData.get("reference") ?? "",
    });
    if (!dpParsed.success) return validationError(dpParsed.error);
    dp = dpParsed.data;
  }
  const reason = String(formData.get("overrideReason") ?? "").trim() || null;

  let salesOrderId = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("preorder", "edit");
    let message = "";
    await db.$transaction(
      async (tx) => {
        if (step === "confirm") {
          await confirmPreOrder(tx, id, dp, user);
          message = "Preorder dikonfirmasi.";
        } else if (step === "allocate") {
          const complete = await allocatePreOrder(tx, id);
          message = complete
            ? "Semua stok sudah dialokasikan. Preorder siap dijadikan SO."
            : "Sebagian stok dialokasikan. Alokasikan lagi saat barang datang.";
        } else if (step === "convert") {
          salesOrderId = await convertPreOrder(tx, id, user, reason);
        } else {
          await cancelPreOrder(tx, id);
          message = "Preorder dibatalkan.";
        }
      },
      { timeout: 20_000 },
    );
    refresh(id, true);
    return { status: "success", message };
  });
  if (result.status === "success" && salesOrderId) redirect(`/penjualan/${salesOrderId}`);
  return result;
}
