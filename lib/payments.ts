import "server-only";
import type { InvoiceStatus, Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { nextDocumentNumber } from "@/lib/document-number";
import { notifyPaymentReceived } from "@/lib/notifications";
import {
  allocateOldestFirst,
  checkAllocations,
  invoiceStatusFor,
  totalOutstanding,
} from "@/lib/payment-rules";
import { formatCurrency } from "@/lib/utils";
import type { PaymentInput } from "@/lib/validators/payment";

type Tx = Prisma.TransactionClient;

type LockedInvoice = {
  id: string;
  number: string;
  status: InvoiceStatus;
  issueDate: Date;
  dueDate: Date;
  total: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
};

/**
 * Locks the customer's open invoices in a fixed order. A concurrent payment waits here,
 * and then sees the amounts the first one paid (an invoice it fully paid drops out).
 */
async function lockOpenInvoices(tx: Tx, customerId: string) {
  return tx.$queryRaw<LockedInvoice[]>`
    SELECT "id", "number", "status", "issueDate", "dueDate", "total", "paidAmount"
    FROM "invoices"
    WHERE "customerId" = ${customerId}::uuid AND "status" IN ('unpaid', 'partial')
    ORDER BY "id"
    FOR UPDATE`;
}

/**
 * Records a customer payment and splits it over open invoices: oldest first, or as the
 * user divided it. Each invoice's paid amount and status move in the same transaction.
 */
export async function recordPayment(
  tx: Tx,
  input: PaymentInput,
  user: CurrentUser,
  /** Already uploaded proof file, if any. */
  proofPath: string | null = null,
) {
  if (input.paymentDate > jakartaToday()) {
    throw new ActionError("Tanggal bayar tidak boleh di masa depan.");
  }
  const invoices = await lockOpenInvoices(tx, input.customerId);
  if (invoices.length === 0) throw new ActionError("Customer ini tidak punya tagihan terbuka.");

  const owed = totalOutstanding(invoices);
  if (owed.lt(input.amount)) {
    throw new ActionError(
      `Jumlah melebihi total piutang customer (${formatCurrency(owed.toString())}).`,
    );
  }
  const result =
    input.allocationMode === "auto"
      ? allocateOldestFirst(invoices, input.amount)
      : checkAllocations(invoices, input.amount, input.allocations);
  if (!result.ok) {
    const inv = invoices.find((i) => i.id === result.invoiceId);
    throw new ActionError(inv ? `${inv.number}: ${result.message}` : result.message);
  }

  const paymentDate = toDateColumn(input.paymentDate);
  const payment = await tx.payment.create({
    data: {
      number: await nextDocumentNumber(tx, "payment", paymentDate),
      customerId: input.customerId,
      paymentDate,
      amount: input.amount,
      method: input.method,
      reference: input.reference,
      notes: input.notes,
      proofPath,
      createdById: user.id,
      allocations: {
        create: result.allocations.map((a) => ({
          invoiceId: a.invoiceId,
          amount: a.amount.toFixed(),
        })),
      },
    },
    select: { id: true, number: true },
  });

  const byId = new Map(invoices.map((i) => [i.id, i]));
  for (const a of result.allocations) {
    const inv = byId.get(a.invoiceId)!;
    const paid = inv.paidAmount.plus(a.amount.toFixed());
    await tx.invoice.update({
      where: { id: inv.id },
      data: { paidAmount: paid, status: invoiceStatusFor(inv.status, inv.total, paid) },
    });
  }
  await notifyPaymentReceived(tx, payment.id, user.id);
  return { ...payment, allocations: result.allocations.length };
}

/**
 * Deletes a payment recorded by mistake and takes its amounts back off the invoices it
 * paid, so they are open again.
 */
export async function deletePayment(tx: Tx, id: string) {
  const [payment] = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "payments" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!payment) throw new ActionError("Pembayaran tidak ditemukan.");
  const preOrder = await tx.preOrder.findUnique({
    where: { downPaymentId: id },
    select: { number: true },
  });
  if (preOrder) {
    throw new ActionError(
      `Pembayaran ini DP preorder ${preOrder.number}. Batalkan preorder untuk menghapusnya.`,
    );
  }
  const allocations = await tx.paymentAllocation.findMany({
    where: { paymentId: id },
    select: { invoiceId: true, amount: true },
  });
  const ids = allocations.map((a) => a.invoiceId);
  const invoices = await tx.$queryRaw<LockedInvoice[]>`
    SELECT "id", "number", "status", "issueDate", "dueDate", "total", "paidAmount"
    FROM "invoices" WHERE "id" = ANY(${ids}::uuid[])
    ORDER BY "id"
    FOR UPDATE`;
  const byId = new Map(invoices.map((i) => [i.id, i]));
  for (const a of allocations) {
    const inv = byId.get(a.invoiceId)!;
    const paid = inv.paidAmount.minus(a.amount);
    if (paid.isNegative()) throw new ActionError(`Data pembayaran ${inv.number} tidak konsisten.`);
    await tx.invoice.update({
      where: { id: inv.id },
      data: { paidAmount: paid, status: invoiceStatusFor(inv.status, inv.total, paid) },
    });
  }
  const { proofPath } = await tx.payment.delete({ where: { id }, select: { proofPath: true } });
  // The caller deletes the stored proof once the transaction has committed.
  return proofPath;
}
