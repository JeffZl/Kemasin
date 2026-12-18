import "server-only";
import type { PreOrderStatus, Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { type PreOrderStep, canStep, planAllocation } from "@/lib/pre-order-rules";
import { confirmSalesOrder } from "@/lib/sales-orders";
import { lockStock } from "@/lib/stock-locks";
import type { DownPaymentInput } from "@/lib/validators/pre-order";
import { formatCurrency } from "@/lib/utils";

type Tx = Prisma.TransactionClient;

const STEP_ERRORS: Record<PreOrderStep, string> = {
  confirm: "Hanya preorder draft yang bisa dikonfirmasi.",
  allocate: "Hanya preorder yang sudah dikonfirmasi yang bisa dialokasikan.",
  convert: "Alokasikan semua stok sebelum preorder dijadikan SO.",
  cancel: "Preorder yang sudah jadi SO tidak bisa dibatalkan.",
};

type LockedPreOrder = {
  status: PreOrderStatus;
  number: string;
  customerId: string;
  warehouseId: string;
  downPayment: Prisma.Decimal;
  downPaymentId: string | null;
};

/** Locks the preorder for the rest of the transaction and checks the step is allowed. */
export async function lockPreOrder(tx: Tx, id: string, step?: PreOrderStep) {
  const [row] = await tx.$queryRaw<LockedPreOrder[]>`
    SELECT "status", "number", "customerId", "warehouseId", "downPayment", "downPaymentId"
    FROM "pre_orders" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!row) throw new ActionError("Preorder tidak ditemukan.");
  if (step && !canStep(row.status, step)) throw new ActionError(STEP_ERRORS[step]);
  return row;
}

/**
 * Draft → confirmed. A down payment becomes a payment of its own, not yet allocated to
 * any invoice; it pays the invoice of the order this preorder turns into.
 */
export async function confirmPreOrder(
  tx: Tx,
  id: string,
  dp: DownPaymentInput | null,
  user: CurrentUser,
) {
  const order = await lockPreOrder(tx, id, "confirm");
  const customer = await tx.customer.findUniqueOrThrow({
    where: { id: order.customerId },
    select: { isActive: true },
  });
  if (!customer.isActive) throw new ActionError("Customer sudah dinonaktifkan.");

  let downPaymentId: string | null = null;
  if (order.downPayment.gt(0)) {
    if (!dp) throw new ActionError("Isi tanggal dan metode pembayaran DP.");
    if (dp.paymentDate > jakartaToday()) {
      throw new ActionError("Tanggal bayar DP tidak boleh di masa depan.");
    }
    const paymentDate = toDateColumn(dp.paymentDate);
    ({ id: downPaymentId } = await tx.payment.create({
      data: {
        number: await nextDocumentNumber(tx, "payment", paymentDate),
        customerId: order.customerId,
        paymentDate,
        amount: order.downPayment,
        method: dp.method,
        reference: dp.reference,
        notes: `DP preorder ${order.number}`,
        createdById: user.id,
      },
      select: { id: true },
    }));
  }
  await tx.preOrder.update({ where: { id }, data: { status: "confirmed", downPaymentId } });
}

/** Reserves free stock for the remaining quantities; may be run again as stock arrives. */
export async function allocatePreOrder(tx: Tx, id: string) {
  const order = await lockPreOrder(tx, id, "allocate");
  const items = await tx.preOrderItem.findMany({
    where: { preOrderId: id },
    select: { id: true, productId: true, quantity: true, allocatedQuantity: true },
  });
  const stock = await lockStock(
    tx,
    order.warehouseId,
    items.map((i) => i.productId),
  );
  const plan = planAllocation(
    items,
    new Map([...stock].map(([productId, s]) => [productId, s.quantity.minus(s.reserved)])),
  );
  if (!plan.ok) throw new ActionError(plan.error);

  for (const line of plan.lines) {
    const row = stock.get(line.productId)!;
    await tx.stock.update({
      where: { id: row.id },
      data: { reserved: { increment: line.quantity.toFixed() } },
    });
    await tx.preOrderItem.update({
      where: { id: line.itemId },
      data: { allocatedQuantity: { increment: line.quantity.toFixed() } },
    });
  }
  if (plan.complete) await tx.preOrder.update({ where: { id }, data: { status: "allocated" } });
  return plan.complete;
}

/** Gives back what the preorder reserved. Never takes a stock row below zero reserved. */
async function releaseReservation(tx: Tx, id: string, warehouseId: string) {
  const items = await tx.preOrderItem.findMany({
    where: { preOrderId: id, allocatedQuantity: { gt: 0 } },
    select: { productId: true, allocatedQuantity: true },
  });
  if (items.length === 0) return;
  const stock = await lockStock(
    tx,
    warehouseId,
    items.map((i) => i.productId),
  );
  for (const item of items) {
    const row = stock.get(item.productId)!;
    const reserved = row.reserved.minus(item.allocatedQuantity);
    await tx.stock.update({
      where: { id: row.id },
      data: { reserved: reserved.isNegative() ? 0 : reserved },
    });
  }
}

/**
 * Allocated → converted: a confirmed sales order with the same lines and totals, after
 * the usual credit check. The reservation is released; the order now holds the goods.
 */
export async function convertPreOrder(
  tx: Tx,
  id: string,
  user: CurrentUser,
  overrideReason: string | null,
) {
  const locked = await lockPreOrder(tx, id, "convert");
  const order = await tx.preOrder.findUniqueOrThrow({
    where: { id },
    include: { items: { orderBy: { id: "asc" } } },
  });
  const warehouse = await tx.warehouse.findUniqueOrThrow({
    where: { id: order.warehouseId },
    select: { isActive: true },
  });
  if (!warehouse.isActive) throw new ActionError("Gudang preorder sudah dinonaktifkan.");
  await releaseReservation(tx, id, order.warehouseId);

  const orderDate = toDateColumn(jakartaToday());
  const note = `Dari preorder ${locked.number}${
    order.downPayment.gt(0) ? `, DP ${formatCurrency(order.downPayment)}` : ""
  }.`;
  const so = await tx.salesOrder.create({
    data: {
      number: await nextDocumentNumber(tx, "sales_order", orderDate),
      customerId: order.customerId,
      salesId: order.salesId,
      warehouseId: order.warehouseId,
      orderDate,
      includeTax: order.includeTax,
      taxRate: order.taxRate,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      taxAmount: order.taxAmount,
      total: order.total,
      notes: order.notes ? `${note}\n${order.notes}` : note,
      createdById: user.id,
      items: {
        create: order.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discount: i.discount,
          lineTotal: i.lineTotal,
        })),
      },
    },
    select: { id: true },
  });
  await confirmSalesOrder(tx, so.id, user, overrideReason);
  await tx.preOrder.update({
    where: { id },
    data: { status: "converted", salesOrderId: so.id },
  });
  return so.id;
}

/** Releases the reservation and removes the down payment record (refunded outside). */
export async function cancelPreOrder(tx: Tx, id: string) {
  const order = await lockPreOrder(tx, id, "cancel");
  await releaseReservation(tx, id, order.warehouseId);
  await tx.preOrder.update({
    where: { id },
    data: { status: "cancelled", downPaymentId: null },
  });
  if (order.downPaymentId) {
    const used = await tx.paymentAllocation.count({ where: { paymentId: order.downPaymentId } });
    if (used > 0) throw new ActionError("DP preorder ini sudah dipakai membayar invoice.");
    await tx.payment.delete({ where: { id: order.downPaymentId } });
  }
}
