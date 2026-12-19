import "server-only";
import { Prisma, type PurchaseOrderStatus } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { fromDateColumn, jakartaToday, toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { notifyGoodsReceived } from "@/lib/notifications";
import { assertQuantitiesFitUnits } from "@/lib/units";
import {
  type PurchaseOrderStep,
  STEP_TARGET,
  canReceive,
  canStep,
  planReceipt,
} from "@/lib/purchase-order-rules";

type Tx = Prisma.TransactionClient;

const STEP_ERRORS: Record<PurchaseOrderStep, string> = {
  order: "Hanya PO draft yang bisa dipesan.",
  complete: "Hanya PO yang barangnya sudah diterima yang bisa diselesaikan.",
  cancel: "PO yang barangnya sudah diterima tidak bisa dibatalkan. Tutup PO atau gunakan retur.",
};

/** Locks the PO row for the rest of the transaction and checks the step is allowed. */
export async function lockPurchaseOrder(tx: Tx, id: string, step?: PurchaseOrderStep) {
  const [row] = await tx.$queryRaw<{ status: PurchaseOrderStatus }[]>`
    SELECT "status" FROM "purchase_orders" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!row) throw new ActionError("Purchase order tidak ditemukan.");
  if (step && !canStep(row.status, step)) throw new ActionError(STEP_ERRORS[step]);
  return row.status;
}

/** Draft → ordered: the PO goes to the supplier. */
export async function orderPurchaseOrder(tx: Tx, id: string) {
  await lockPurchaseOrder(tx, id, "order");
  const po = await tx.purchaseOrder.findUniqueOrThrow({
    where: { id },
    select: { supplier: { select: { isActive: true } } },
  });
  if (!po.supplier.isActive) throw new ActionError("Supplier sudah dinonaktifkan.");
  await tx.purchaseOrder.update({ where: { id }, data: { status: STEP_TARGET.order } });
}

/**
 * Partially received or received → completed. Closing a PO that still has goods
 * outstanding gives up on them, which is written into the notes.
 */
export async function completePurchaseOrder(tx: Tx, id: string, user: CurrentUser) {
  const status = await lockPurchaseOrder(tx, id, "complete");
  let notes: string | null | undefined;
  if (status === "partially_received") {
    const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id }, select: { notes: true } });
    const line = `[Ditutup sebelum diterima penuh oleh ${user.fullName}]`;
    notes = po.notes ? `${po.notes}\n${line}` : line;
  }
  await tx.purchaseOrder.update({
    where: { id },
    data: { status: STEP_TARGET.complete, ...(notes !== undefined && { notes }) },
  });
}

export async function cancelPurchaseOrder(tx: Tx, id: string) {
  await lockPurchaseOrder(tx, id, "cancel");
  await tx.purchaseOrder.update({ where: { id }, data: { status: STEP_TARGET.cancel } });
}

export type ReceiveInput = {
  purchaseOrderId: string;
  receivedDate: string;
  notes: string | null;
  items: { itemId: string; quantity: string }[];
};

/**
 * Records a goods receipt: stock goes into the PO's warehouse with one ledger row per
 * receipt line, the PO lines count what has arrived, and the PO becomes partially
 * received or received. Each received product's purchase price becomes the PO price.
 */
export async function receiveGoods(tx: Tx, input: ReceiveInput, user: CurrentUser) {
  const id = input.purchaseOrderId;
  const status = await lockPurchaseOrder(tx, id);
  if (!canReceive(status)) {
    throw new ActionError("Barang hanya bisa diterima untuk PO yang sudah dipesan.");
  }
  const po = await tx.purchaseOrder.findUniqueOrThrow({
    where: { id },
    select: {
      warehouseId: true,
      orderDate: true,
      warehouse: { select: { isActive: true } },
      items: {
        select: {
          id: true,
          productId: true,
          quantity: true,
          receivedQuantity: true,
          unitPrice: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  if (!po.warehouse.isActive) throw new ActionError("Gudang tujuan PO sudah dinonaktifkan.");
  if (input.receivedDate < fromDateColumn(po.orderDate)) {
    throw new ActionError("Tanggal terima tidak boleh sebelum tanggal PO.");
  }
  if (input.receivedDate > jakartaToday()) {
    throw new ActionError("Tanggal terima tidak boleh di masa depan.");
  }

  const plan = planReceipt(po.items, input.items);
  if (!plan.ok) {
    const item = po.items.find((i) => i.id === plan.itemId);
    throw new ActionError(item ? `${item.product.name}: ${plan.message}` : plan.message);
  }
  const itemById = new Map(po.items.map((i) => [i.id, i]));
  await assertQuantitiesFitUnits(
    tx,
    plan.lines.map((l) => ({ productId: itemById.get(l.itemId)!.productId, quantity: l.quantity })),
  );

  const receivedDate = toDateColumn(input.receivedDate);
  const receipt = await tx.goodsReceipt.create({
    data: {
      number: await nextDocumentNumber(tx, "goods_receipt", receivedDate),
      purchaseOrderId: id,
      warehouseId: po.warehouseId,
      receivedDate,
      notes: input.notes,
      receivedById: user.id,
      items: {
        create: plan.lines.map((l) => ({
          purchaseOrderItemId: l.itemId,
          productId: itemById.get(l.itemId)!.productId,
          quantity: l.quantity.toFixed(),
        })),
      },
    },
    select: {
      id: true,
      number: true,
      items: { select: { id: true, purchaseOrderItemId: true, productId: true, quantity: true } },
    },
  });

  // Make sure every product has a stock row, then lock them in a fixed order.
  const productIds = [...new Set(receipt.items.map((i) => i.productId))].sort();
  await tx.stock.createMany({
    data: productIds.map((productId) => ({ productId, warehouseId: po.warehouseId })),
    skipDuplicates: true,
  });
  const rows = await tx.$queryRaw<{ id: string; productId: string; quantity: Prisma.Decimal }[]>`
    SELECT "id", "productId", "quantity" FROM "stocks"
    WHERE "warehouseId" = ${po.warehouseId}::uuid AND "productId" = ANY(${productIds}::uuid[])
    ORDER BY "productId"
    FOR UPDATE`;
  const stock = new Map(rows.map((r) => [r.productId, r]));

  for (const line of receipt.items) {
    const row = stock.get(line.productId)!;
    const balance = row.quantity.plus(line.quantity);
    row.quantity = balance;
    await tx.stock.update({ where: { id: row.id }, data: { quantity: balance } });
    await tx.stockMovement.create({
      data: {
        productId: line.productId,
        warehouseId: po.warehouseId,
        type: "in",
        quantityChange: line.quantity,
        balanceAfter: balance,
        referenceType: "goods_receipt",
        referenceId: receipt.id,
        referenceItemId: line.id,
        createdById: user.id,
      },
    });
    await tx.purchaseOrderItem.update({
      where: { id: line.purchaseOrderItemId },
      data: { receivedQuantity: { increment: line.quantity } },
    });
    // The latest receipt sets the product's purchase price (a free line doesn't).
    const price = itemById.get(line.purchaseOrderItemId)!.unitPrice;
    if (price.gt(0)) {
      await tx.product.update({ where: { id: line.productId }, data: { purchasePrice: price } });
    }
  }

  await tx.purchaseOrder.update({
    where: { id },
    data: { status: plan.fullyReceived ? "received" : "partially_received" },
  });
  await notifyGoodsReceived(
    tx,
    id,
    { number: receipt.number, fullyReceived: plan.fullyReceived },
    user.id,
  );
  return { id: receipt.id, number: receipt.number, fullyReceived: plan.fullyReceived };
}
