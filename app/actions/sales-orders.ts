"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { type CurrentUser, authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { findOpenDelivery } from "@/lib/deliveries";
import { toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { runAction } from "@/lib/run-action";
import {
  cancelSalesOrder,
  completeSalesOrder,
  confirmSalesOrder,
  lockSalesOrder,
  shipSalesOrder,
} from "@/lib/sales-orders";
import { isEditable } from "@/lib/sales-order-rules";
import { getTaxSettings } from "@/lib/settings";
import { calculateTotals } from "@/lib/tax";
import { idSchema } from "@/lib/validators/product";
import {
  type SalesOrderInput,
  salesOrderFormValues,
  salesOrderSchema,
  updateSalesOrderSchema,
} from "@/lib/validators/sales-order";

/** Validates references and computes totals on the server; the browser's numbers are ignored. */
async function buildOrder(input: SalesOrderInput, user: CurrentUser) {
  const [customer, warehouse, products, tax] = await Promise.all([
    db.customer.findUnique({
      where: { id: input.customerId },
      select: { isActive: true, salesId: true },
    }),
    db.warehouse.findUnique({ where: { id: input.warehouseId }, select: { isActive: true } }),
    db.product.findMany({
      where: { id: { in: input.items.map((i) => i.productId) } },
      select: { id: true, isActive: true, name: true },
    }),
    getTaxSettings(),
  ]);
  if (!customer?.isActive) throw new ActionError("Customer tidak aktif. Pilih customer lain.");
  if (!warehouse?.isActive) throw new ActionError("Gudang tidak aktif. Pilih gudang lain.");
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const item of input.items) {
    const product = byId.get(item.productId);
    if (!product) throw new ActionError("Ada produk yang tidak ditemukan. Muat ulang halaman.");
    if (!product.isActive) throw new ActionError(`Produk ${product.name} sudah dinonaktifkan.`);
  }

  let totals;
  try {
    totals = calculateTotals(input.items, {
      includeTax: input.includeTax,
      taxRate: tax.ppnRate,
      discountAmount: input.discountAmount,
    });
  } catch (error) {
    throw new ActionError(error instanceof Error ? error.message : "Total tidak valid.");
  }

  return {
    header: {
      customerId: input.customerId,
      warehouseId: input.warehouseId,
      // A sales person owns the orders they create; otherwise the customer's sales.
      salesId: user.role === "sales" ? user.id : customer.salesId,
      orderDate: toDateColumn(input.orderDate),
      includeTax: input.includeTax,
      taxRate: totals.taxRate.toFixed(),
      subtotal: totals.subtotal.toFixed(),
      discountAmount: totals.discountAmount.toFixed(),
      taxAmount: totals.taxAmount.toFixed(),
      total: totals.total.toFixed(),
      notes: input.notes,
    },
    items: input.items.map((item, i) => ({
      productId: item.productId,
      quantity: totals.lines[i].quantity.toFixed(),
      unitPrice: totals.lines[i].unitPrice.toFixed(),
      discount: totals.lines[i].discount.toFixed(),
      lineTotal: totals.lines[i].lineTotal.toFixed(),
    })),
  };
}

function refresh(id?: string) {
  revalidatePath("/penjualan");
  if (id) revalidatePath(`/penjualan/${id}`);
  revalidatePath("/customer", "layout");
  revalidatePath("/stok", "layout");
  revalidatePath("/produk", "layout");
  revalidatePath("/pengiriman", "layout");
}

export async function createSalesOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = salesOrderSchema.safeParse(salesOrderFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("penjualan", "create");
    const order = await buildOrder(parsed.data, user);
    ({ id } = await db.$transaction(async (tx) =>
      tx.salesOrder.create({
        data: {
          ...order.header,
          number: await nextDocumentNumber(tx, "sales_order", order.header.orderDate),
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
  redirect(`/penjualan/${id}`);
}

export async function updateSalesOrderAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateSalesOrderSchema.safeParse({
    ...salesOrderFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    const user = await authorize("penjualan", "edit");
    const order = await buildOrder(parsed.data, user);
    await db.$transaction(async (tx) => {
      const status = await lockSalesOrder(tx, id);
      if (!isEditable(status)) throw new ActionError("Hanya SO draft yang bisa diubah.");
      const current = await tx.salesOrder.findUniqueOrThrow({
        where: { id },
        select: { salesId: true },
      });
      await tx.salesOrderItem.deleteMany({ where: { salesOrderId: id } });
      await tx.salesOrder.update({
        where: { id },
        // Editing doesn't move the order to another sales person.
        data: { ...order.header, salesId: current.salesId, items: { create: order.items } },
      });
    });
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh(id);
  redirect(`/penjualan/${id}`);
}

const STEP_MESSAGES = {
  confirm: "SO dikonfirmasi.",
  ship: "SO dikirim. Stok sudah dikurangi.",
  complete: "SO selesai. Invoice sudah dibuat.",
  cancel: "SO dibatalkan.",
} as const;

/** One action for all status steps; the step comes from the submit button. */
export async function salesOrderStepAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  const step = formData.get("step");
  if (!parsed.success || typeof step !== "string" || !(step in STEP_MESSAGES)) {
    return { status: "error", message: "Permintaan tidak valid." };
  }
  const { id } = parsed.data;
  const reason = String(formData.get("overrideReason") ?? "") || null;

  return runAction(async () => {
    const user = await authorize("penjualan", "edit");
    await db.$transaction(
      async (tx) => {
        if (step === "ship" || step === "complete") {
          const open = await findOpenDelivery(tx, id);
          if (open) {
            throw new ActionError(
              `SO ini dikirim lewat surat jalan ${open.number}. Proses dari halaman pengiriman.`,
            );
          }
        }
        if (step === "confirm") await confirmSalesOrder(tx, id, user, reason);
        else if (step === "ship") await shipSalesOrder(tx, id, user);
        else if (step === "complete") await completeSalesOrder(tx, id, user);
        else await cancelSalesOrder(tx, id);
      },
      { timeout: 20_000 },
    );
    refresh(id);
    return { status: "success", message: STEP_MESSAGES[step as keyof typeof STEP_MESSAGES] };
  });
}
