import "server-only";
import Decimal from "decimal.js";
import type { Prisma, ReturnStatus, ReturnType } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { notifyLowStock } from "@/lib/notifications";
import { assertQuantitiesFitUnits } from "@/lib/units";
import { invoiceStatusFor } from "@/lib/payment-rules";
import { lockPurchaseOrder } from "@/lib/purchase-orders";
import {
  COUNTED_RETURN_STATUSES,
  type SourceLine,
  planReturn,
  reduceInvoice,
  restocks,
  returnValue,
  splitCredit,
} from "@/lib/return-rules";
import { lockSalesOrder } from "@/lib/sales-orders";
import { lockStock } from "@/lib/stock-locks";
import { formatCurrency, formatNumber } from "@/lib/utils";
import type { ReturnInput } from "@/lib/validators/return";

type Tx = Prisma.TransactionClient;

const RETURNABLE_PO = new Set(["partially_received", "received", "completed"]);

/** Quantities per product already on other returns of the same document. */
export async function returnedQuantities(
  tx: Pick<Tx, "returnItem">,
  source: { salesOrderId: string } | { purchaseOrderId: string },
) {
  const rows = await tx.returnItem.groupBy({
    by: ["productId"],
    where: { return: { ...source, status: { in: [...COUNTED_RETURN_STATUSES] } } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.productId, r._sum.quantity ?? new Decimal(0)]));
}

/** What a document offers to return: its lines, the date, and its totals for pricing. */
export async function returnSource(
  tx: Tx,
  input: { type: ReturnType; salesOrderId: string | null; purchaseOrderId: string | null },
) {
  if (input.type === "customer") {
    const id = input.salesOrderId!;
    const status = await lockSalesOrder(tx, id);
    if (status !== "completed")
      throw new ActionError("Retur customer hanya untuk SO yang selesai.");
    const order = await tx.salesOrder.findUniqueOrThrow({
      where: { id },
      select: {
        customerId: true,
        warehouseId: true,
        orderDate: true,
        subtotal: true,
        total: true,
        items: {
          select: {
            productId: true,
            quantity: true,
            lineTotal: true,
            product: { select: { name: true } },
          },
        },
      },
    });
    return {
      date: order.orderDate,
      warehouseId: order.warehouseId,
      party: { customerId: order.customerId, salesOrderId: id },
      lines: order.items.map<SourceLine>((i) => ({
        productId: i.productId,
        name: i.product.name,
        quantity: i.quantity,
        lineTotal: i.lineTotal,
      })),
      documentLines: order.subtotal,
      documentTotal: order.total,
      returned: await returnedQuantities(tx, { salesOrderId: id }),
    };
  }
  const id = input.purchaseOrderId!;
  const status = await lockPurchaseOrder(tx, id);
  if (!RETURNABLE_PO.has(status)) {
    throw new ActionError("Retur ke supplier hanya untuk PO yang barangnya sudah diterima.");
  }
  const order = await tx.purchaseOrder.findUniqueOrThrow({
    where: { id },
    select: {
      supplierId: true,
      warehouseId: true,
      orderDate: true,
      subtotal: true,
      total: true,
      items: {
        select: {
          productId: true,
          receivedQuantity: true,
          unitPrice: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  return {
    date: order.orderDate,
    warehouseId: order.warehouseId,
    party: { supplierId: order.supplierId, purchaseOrderId: id },
    // Only what arrived can go back.
    lines: order.items
      .filter((i) => i.receivedQuantity.gt(0))
      .map<SourceLine>((i) => ({
        productId: i.productId,
        name: i.product.name,
        quantity: i.receivedQuantity,
        lineTotal: i.unitPrice.mul(i.receivedQuantity),
      })),
    documentLines: order.subtotal,
    documentTotal: order.total,
    returned: await returnedQuantities(tx, { purchaseOrderId: id }),
  };
}

/**
 * Records a return waiting to be processed. The source document is locked, and drafts
 * count against what is left, so two returns can't take back the same goods.
 */
export async function createReturn(tx: Tx, input: ReturnInput, user: CurrentUser) {
  const source = await returnSource(tx, input);
  const returnDate = toDateColumn(input.returnDate);
  if (returnDate < source.date) {
    throw new ActionError("Tanggal retur tidak boleh sebelum tanggal dokumen asal.");
  }
  if (input.returnDate > jakartaToday()) {
    throw new ActionError("Tanggal retur tidak boleh di masa depan.");
  }
  const plan = planReturn(
    source.lines,
    source.returned,
    input.items.map((i) => ({
      ...i,
      condition: input.type === "customer" ? (i.condition ?? "baik") : null,
    })),
  );
  if (!plan.ok) throw new ActionError(plan.error);
  await assertQuantitiesFitUnits(tx, input.items);

  return tx.return.create({
    data: {
      number: await nextDocumentNumber(
        tx,
        input.type === "customer" ? "customer_return" : "supplier_return",
        returnDate,
      ),
      type: input.type,
      ...source.party,
      warehouseId: source.warehouseId,
      returnDate,
      reason: input.reason,
      notes: input.notes,
      totalAmount: returnValue(plan.subtotal, source.documentLines, source.documentTotal).toFixed(),
      createdById: user.id,
      items: {
        create: plan.lines.map((l) => ({
          productId: l.productId,
          quantity: l.quantity.toFixed(),
          unitPrice: l.unitPrice.toFixed(),
          lineTotal: l.lineTotal.toFixed(),
          condition: l.condition,
        })),
      },
    },
    select: { id: true },
  });
}

type LockedReturn = {
  status: ReturnStatus;
  type: ReturnType;
  number: string;
  warehouseId: string;
  salesOrderId: string | null;
  totalAmount: Prisma.Decimal;
  notes: string | null;
};

async function lockReturn(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<LockedReturn[]>`
    SELECT "status", "type", "number", "warehouseId", "salesOrderId", "totalAmount", "notes"
    FROM "returns" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!row) throw new ActionError("Retur tidak ditemukan.");
  if (row.status !== "draft") throw new ActionError("Retur ini sudah diproses.");
  return row;
}

const appendNote = (notes: string | null, line: string) => (notes ? `${notes}\n${line}` : line);

/**
 * Customer return: good goods back into stock, the value off the order's invoice (any
 * part over its open balance is to be refunded). Supplier return: goods leave stock.
 */
export async function completeReturn(tx: Tx, id: string, user: CurrentUser) {
  const ret = await lockReturn(tx, id);
  const items = await tx.returnItem.findMany({
    where: { returnId: id },
    select: {
      id: true,
      productId: true,
      quantity: true,
      condition: true,
      product: { select: { name: true } },
    },
  });
  const customer = ret.type === "customer";
  const moving = items.filter((i) => !customer || restocks(i.condition));
  const stock = await lockStock(
    tx,
    ret.warehouseId,
    moving.map((i) => i.productId),
  );

  for (const item of moving) {
    const row = stock.get(item.productId)!;
    if (!customer) {
      const available = row.quantity.minus(row.reserved);
      if (item.quantity.gt(available)) {
        throw new ActionError(
          `Stok ${item.product.name} tidak cukup untuk diretur (tersedia ${formatNumber(available.toString(), { maxFractionDigits: 3 })}).`,
        );
      }
    }
    const change = customer ? item.quantity : item.quantity.neg();
    const balance = row.quantity.plus(change);
    row.quantity = balance;
    await tx.stock.update({ where: { id: row.id }, data: { quantity: balance } });
    await tx.stockMovement.create({
      data: {
        productId: item.productId,
        warehouseId: ret.warehouseId,
        type: customer ? "in" : "out",
        quantityChange: change,
        balanceAfter: balance,
        referenceType: customer ? "customer_return" : "supplier_return",
        referenceId: id,
        referenceItemId: item.id,
        createdById: user.id,
      },
    });
  }

  if (!customer) {
    await notifyLowStock(
      tx,
      moving.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      user.id,
    );
  }

  let notes = ret.notes;
  if (customer) notes = appendNote(notes, await creditInvoice(tx, ret));
  await tx.return.update({ where: { id }, data: { status: "completed", notes } });
}

/** Lowers the order's active invoice by the return value; returns a note for the record. */
async function creditInvoice(tx: Tx, ret: LockedReturn) {
  const [invoice] = await tx.$queryRaw<
    {
      id: string;
      number: string;
      status: "unpaid" | "partial" | "paid" | "cancelled";
      subtotal: Prisma.Decimal;
      taxAmount: Prisma.Decimal;
      total: Prisma.Decimal;
      paidAmount: Prisma.Decimal;
      notes: string | null;
    }[]
  >`
    SELECT "id", "number", "status", "subtotal", "taxAmount", "total", "paidAmount", "notes"
    FROM "invoices"
    WHERE "salesOrderId" = ${ret.salesOrderId}::uuid AND "status" <> 'cancelled'
    ORDER BY "createdAt" DESC LIMIT 1
    FOR UPDATE`;
  if (!invoice) {
    return `[Tidak ada invoice aktif; nilai retur ${formatCurrency(ret.totalAmount)} dikembalikan ke customer.]`;
  }
  const { credited, refund } = splitCredit(ret.totalAmount, invoice.total, invoice.paidAmount);
  if (credited.gt(0)) {
    const reduced = reduceInvoice(invoice, credited);
    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        total: reduced.total.toFixed(),
        subtotal: reduced.subtotal.toFixed(),
        taxAmount: reduced.taxAmount.toFixed(),
        status: invoiceStatusFor(invoice.status, reduced.total, invoice.paidAmount),
        notes: appendNote(
          invoice.notes,
          `[Dikurangi retur ${ret.number}: ${formatCurrency(credited.toFixed())}]`,
        ),
      },
    });
  }
  const parts = [`dikreditkan ke ${invoice.number} ${formatCurrency(credited.toFixed())}`];
  if (refund.gt(0)) parts.push(`dikembalikan ke customer ${formatCurrency(refund.toFixed())}`);
  return `[Nilai retur ${parts.join("; ")}.]`;
}

export async function rejectReturn(tx: Tx, id: string, user: CurrentUser, reason: string | null) {
  const ret = await lockReturn(tx, id);
  const line = `[Ditolak oleh ${user.fullName}${reason ? `: ${reason}` : ""}]`;
  await tx.return.update({
    where: { id },
    data: { status: "rejected", notes: appendNote(ret.notes, line) },
  });
}
