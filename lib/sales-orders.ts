import "server-only";
import { Prisma, type SalesOrderStatus } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { addDays, jakartaToday, toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import {
  notifyInvoiceCreated,
  notifyLowStock,
  notifySalesOrderConfirmed,
} from "@/lib/notifications";
import { invoiceStatusFor } from "@/lib/payment-rules";
import { downPaymentApplied } from "@/lib/pre-order-rules";
import { getCreditExposure } from "@/lib/queries/customers";
import {
  type SalesOrderStep,
  STEP_TARGET,
  canOverrideCredit,
  canStep,
  checkCredit,
  findShortages,
} from "@/lib/sales-order-rules";
import { formatCurrency, formatNumber } from "@/lib/utils";

type Tx = Prisma.TransactionClient;

const STEP_ERRORS: Record<SalesOrderStep, string> = {
  confirm: "Hanya SO draft yang bisa dikonfirmasi.",
  ship: "Hanya SO yang sudah dikonfirmasi yang bisa dikirim.",
  complete: "Hanya SO yang sedang dikirim yang bisa diselesaikan.",
  cancel: "SO yang sudah dikirim tidak bisa dibatalkan. Gunakan retur.",
};

/** Locks the order row for the rest of the transaction and checks the step is allowed. */
export async function lockSalesOrder(tx: Tx, id: string, step?: SalesOrderStep) {
  const [row] = await tx.$queryRaw<{ status: SalesOrderStatus }[]>`
    SELECT "status" FROM "sales_orders" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!row) throw new ActionError("Sales order tidak ditemukan.");
  if (step && !canStep(row.status, step)) throw new ActionError(STEP_ERRORS[step]);
  return row.status;
}

/**
 * Draft → confirmed, after the credit check. The customer row is locked so two orders
 * for the same customer can't both pass against the same remaining limit.
 */
export async function confirmSalesOrder(
  tx: Tx,
  id: string,
  user: CurrentUser,
  overrideReason?: string | null,
) {
  await lockSalesOrder(tx, id, "confirm");
  const order = await tx.salesOrder.findUniqueOrThrow({
    where: { id },
    select: { customerId: true, total: true, notes: true },
  });
  const [customer] = await tx.$queryRaw<
    { name: string; isActive: boolean; creditLimit: Prisma.Decimal }[]
  >`SELECT "name", "isActive", "creditLimit" FROM "customers" WHERE "id" = ${order.customerId}::uuid FOR UPDATE`;
  if (!customer.isActive) throw new ActionError("Customer sudah dinonaktifkan.");

  const exposure = await getCreditExposure(order.customerId, tx);
  const credit = checkCredit(customer.creditLimit, exposure.total, order.total);
  let notes = order.notes;
  if (!credit.ok) {
    const over = `Melebihi limit kredit ${formatCurrency(credit.exceededBy)}`;
    if (!canOverrideCredit(user.role)) {
      throw new ActionError(`${over}. Minta owner atau admin untuk menyetujui SO ini.`);
    }
    if (!overrideReason || overrideReason.trim().length < 5) {
      throw new ActionError(`${over}. Tulis alasan persetujuan (minimal 5 karakter).`);
    }
    const line = `[${over}, disetujui ${user.fullName}: ${overrideReason.trim()}]`;
    notes = notes ? `${notes}\n${line}` : line;
  }
  await tx.salesOrder.update({ where: { id }, data: { status: STEP_TARGET.confirm, notes } });
  await notifySalesOrderConfirmed(tx, id, user.id);
}

/**
 * Confirmed → shipping: stock leaves the warehouse. Stock rows are locked in a fixed
 * order (by product) so concurrent shipments can't deadlock or oversell, and each line
 * writes one ledger row keyed by the line id, which the database keeps unique.
 */
export async function shipSalesOrder(tx: Tx, id: string, user: CurrentUser) {
  await lockSalesOrder(tx, id, "ship");
  const order = await tx.salesOrder.findUniqueOrThrow({
    where: { id },
    select: {
      warehouseId: true,
      items: { select: { id: true, productId: true, quantity: true } },
    },
  });
  const productIds = [...new Set(order.items.map((i) => i.productId))].sort();
  const rows = await tx.$queryRaw<
    { id: string; productId: string; quantity: Prisma.Decimal; reserved: Prisma.Decimal }[]
  >`
    SELECT "id", "productId", "quantity", "reserved" FROM "stocks"
    WHERE "warehouseId" = ${order.warehouseId}::uuid AND "productId" = ANY(${productIds}::uuid[])
    ORDER BY "productId"
    FOR UPDATE`;
  const stock = new Map(rows.map((r) => [r.productId, r]));

  const shortages = findShortages(order.items, stock);
  if (shortages.length > 0) {
    const products = await tx.product.findMany({
      where: { id: { in: shortages.map((s) => s.productId) } },
      select: { id: true, name: true },
    });
    const name = new Map(products.map((p) => [p.id, p.name]));
    const qty = (v: { toString(): string }) => formatNumber(v.toString(), { maxFractionDigits: 3 });
    throw new ActionError(
      `Stok tidak cukup: ${shortages
        .map(
          (s) => `${name.get(s.productId)} (tersedia ${qty(s.available)}, perlu ${qty(s.needed)})`,
        )
        .join("; ")}.`,
    );
  }

  for (const item of order.items) {
    const row = stock.get(item.productId)!;
    const balance = row.quantity.minus(item.quantity);
    row.quantity = balance;
    await tx.stock.update({ where: { id: row.id }, data: { quantity: balance } });
    await tx.stockMovement.create({
      data: {
        productId: item.productId,
        warehouseId: order.warehouseId,
        type: "out",
        quantityChange: item.quantity.neg(),
        balanceAfter: balance,
        referenceType: "sales_order",
        referenceId: id,
        referenceItemId: item.id,
        createdById: user.id,
      },
    });
  }
  await tx.salesOrder.update({
    where: { id },
    data: { status: STEP_TARGET.ship, shippedAt: new Date() },
  });
  await notifyLowStock(
    tx,
    order.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    user.id,
  );
}

/**
 * Shipping → completed, and an invoice if the order has no active one. Issued today
 * (WIB), due after the customer's payment term.
 */
export async function completeSalesOrder(tx: Tx, id: string, user: CurrentUser) {
  await lockSalesOrder(tx, id, "complete");
  const order = await tx.salesOrder.update({
    where: { id },
    data: { status: STEP_TARGET.complete, completedAt: new Date() },
    select: {
      customerId: true,
      subtotal: true,
      discountAmount: true,
      taxAmount: true,
      total: true,
      customer: { select: { paymentTermDays: true } },
    },
  });
  const active = await tx.invoice.count({
    where: { salesOrderId: id, status: { not: "cancelled" } },
  });
  if (active > 0) return;

  const issueDate = toDateColumn(jakartaToday());
  const invoice = await tx.invoice.create({
    data: {
      number: await nextDocumentNumber(tx, "invoice"),
      salesOrderId: id,
      customerId: order.customerId,
      issueDate,
      dueDate: addDays(issueDate, order.customer.paymentTermDays),
      // The invoice has no discount column: its subtotal is the taxable base.
      subtotal: order.subtotal.minus(order.discountAmount),
      taxAmount: order.taxAmount,
      total: order.total,
      createdById: user.id,
    },
    select: { id: true, total: true },
  });
  await applyDownPayment(tx, id, invoice);
  await notifyInvoiceCreated(tx, invoice.id, user.id);
}

/**
 * An order converted from a preorder: the preorder's down payment, kept unallocated
 * since confirmation, now pays the new invoice (up to its total).
 */
async function applyDownPayment(
  tx: Tx,
  salesOrderId: string,
  invoice: { id: string; total: Prisma.Decimal },
) {
  const preOrder = await tx.preOrder.findUnique({
    where: { salesOrderId },
    select: { downPaymentId: true },
  });
  if (!preOrder?.downPaymentId) return;
  const [payment] = await tx.$queryRaw<{ amount: Prisma.Decimal }[]>`
    SELECT "amount" FROM "payments" WHERE "id" = ${preOrder.downPaymentId}::uuid FOR UPDATE`;
  if (!payment) return;
  const used = await tx.paymentAllocation.aggregate({
    where: { paymentId: preOrder.downPaymentId },
    _sum: { amount: true },
  });
  const amount = downPaymentApplied(payment.amount.minus(used._sum.amount ?? 0), invoice.total);
  if (amount.lte(0)) return;
  await tx.paymentAllocation.create({
    data: { paymentId: preOrder.downPaymentId, invoiceId: invoice.id, amount: amount.toFixed() },
  });
  await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      paidAmount: amount.toFixed(),
      status: invoiceStatusFor("unpaid", invoice.total, amount),
    },
  });
}

/** A cancelled order takes its waiting delivery notes with it. */
export async function cancelSalesOrder(tx: Tx, id: string) {
  await lockSalesOrder(tx, id, "cancel");
  await tx.salesOrder.update({ where: { id }, data: { status: STEP_TARGET.cancel } });
  await tx.delivery.updateMany({
    where: { salesOrderId: id, status: "pending" },
    data: { status: "cancelled" },
  });
}
