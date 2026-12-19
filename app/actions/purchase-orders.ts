"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertQuantitiesFitUnits } from "@/lib/units";
import { toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { isEditable } from "@/lib/purchase-order-rules";
import {
  cancelPurchaseOrder,
  completePurchaseOrder,
  lockPurchaseOrder,
  orderPurchaseOrder,
  receiveGoods,
} from "@/lib/purchase-orders";
import { runAction } from "@/lib/run-action";
import { getTaxSettings } from "@/lib/settings";
import { calculateTotals } from "@/lib/tax";
import { idSchema } from "@/lib/validators/product";
import {
  type PurchaseOrderInput,
  goodsReceiptFormValues,
  goodsReceiptSchema,
  purchaseOrderFormValues,
  purchaseOrderSchema,
  updatePurchaseOrderSchema,
} from "@/lib/validators/purchase-order";

// Managing PO documents needs pembelian:create (purchasing, owner, admin). Receiving goods
// needs pembelian:edit, which the warehouse role has as well.
const manage = () => authorize("pembelian", "create");
const receive = () => authorize("pembelian", "edit");

/** Validates references and computes totals on the server; the browser's numbers are ignored. */
async function buildOrder(input: PurchaseOrderInput) {
  const [supplier, warehouse, products, tax] = await Promise.all([
    db.supplier.findUnique({ where: { id: input.supplierId }, select: { isActive: true } }),
    db.warehouse.findUnique({ where: { id: input.warehouseId }, select: { isActive: true } }),
    db.product.findMany({
      where: { id: { in: input.items.map((i) => i.productId) } },
      select: { id: true, isActive: true, name: true },
    }),
    getTaxSettings(),
  ]);
  if (!supplier?.isActive) throw new ActionError("Supplier tidak aktif. Pilih supplier lain.");
  if (!warehouse?.isActive) throw new ActionError("Gudang tidak aktif. Pilih gudang lain.");
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const item of input.items) {
    const product = byId.get(item.productId);
    if (!product) throw new ActionError("Ada produk yang tidak ditemukan. Muat ulang halaman.");
    if (!product.isActive) throw new ActionError(`Produk ${product.name} sudah dinonaktifkan.`);
  }
  await assertQuantitiesFitUnits(db, input.items);

  let totals;
  try {
    totals = calculateTotals(input.items, {
      includeTax: input.includeTax,
      taxRate: tax.ppnRate,
    });
  } catch (error) {
    throw new ActionError(error instanceof Error ? error.message : "Total tidak valid.");
  }

  return {
    header: {
      supplierId: input.supplierId,
      warehouseId: input.warehouseId,
      orderDate: toDateColumn(input.orderDate),
      expectedDate: input.expectedDate ? toDateColumn(input.expectedDate) : null,
      includeTax: input.includeTax,
      taxRate: totals.taxRate.toFixed(),
      subtotal: totals.subtotal.toFixed(),
      taxAmount: totals.taxAmount.toFixed(),
      total: totals.total.toFixed(),
      notes: input.notes,
    },
    items: input.items.map((item, i) => ({
      productId: item.productId,
      quantity: totals.lines[i].quantity.toFixed(),
      unitPrice: totals.lines[i].unitPrice.toFixed(),
      lineTotal: totals.lines[i].lineTotal.toFixed(),
    })),
  };
}

function refresh(id?: string) {
  revalidatePath("/pembelian");
  if (id) revalidatePath(`/pembelian/${id}`);
  revalidatePath("/supplier", "layout");
}

function refreshStock(id: string) {
  refresh(id);
  revalidatePath("/stok", "layout");
  revalidatePath("/produk", "layout");
}

export async function createPurchaseOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = purchaseOrderSchema.safeParse(purchaseOrderFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await manage();
    const order = await buildOrder(parsed.data);
    ({ id } = await db.$transaction(async (tx) =>
      tx.purchaseOrder.create({
        data: {
          ...order.header,
          number: await nextDocumentNumber(tx, "purchase_order", order.header.orderDate),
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
  redirect(`/pembelian/${id}`);
}

export async function updatePurchaseOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updatePurchaseOrderSchema.safeParse({
    ...purchaseOrderFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await manage();
    const order = await buildOrder(parsed.data);
    await db.$transaction(async (tx) => {
      const status = await lockPurchaseOrder(tx, id);
      if (!isEditable(status)) throw new ActionError("Hanya PO draft yang bisa diubah.");
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });
      await tx.purchaseOrder.update({
        where: { id },
        data: { ...order.header, items: { create: order.items } },
      });
    });
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh(id);
  redirect(`/pembelian/${id}`);
}

const STEP_MESSAGES = {
  order: "PO dipesan ke supplier.",
  complete: "PO selesai.",
  cancel: "PO dibatalkan.",
} as const;

/** One action for all status steps; the step comes from a hidden field. */
export async function purchaseOrderStepAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const step = formData.get("step");
  if (!parsed.success || typeof step !== "string" || !(step in STEP_MESSAGES)) {
    return { status: "error", message: "Permintaan tidak valid." };
  }
  const { id } = parsed.data;

  return runAction(async () => {
    const user = await manage();
    await db.$transaction(async (tx) => {
      if (step === "order") await orderPurchaseOrder(tx, id);
      else if (step === "complete") await completePurchaseOrder(tx, id, user);
      else await cancelPurchaseOrder(tx, id);
    });
    refresh(id);
    return { status: "success", message: STEP_MESSAGES[step as keyof typeof STEP_MESSAGES] };
  });
}

export async function receiveGoodsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = goodsReceiptSchema.safeParse(goodsReceiptFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);
  const id = parsed.data.purchaseOrderId;

  const result = await runAction<undefined>(async () => {
    const user = await receive();
    await db.$transaction(async (tx) => receiveGoods(tx, parsed.data, user), {
      timeout: 20_000,
    });
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refreshStock(id);
  redirect(`/pembelian/${id}`);
}
