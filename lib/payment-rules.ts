import Decimal from "decimal.js";
import type { InvoiceStatus, PaymentMethod } from "@/generated/prisma/enums";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export const PAYMENT_METHODS = ["transfer", "cash", "giro", "lainnya"] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transfer: "Transfer",
  cash: "Tunai",
  giro: "Giro",
  lainnya: "Lainnya",
};

export type OpenInvoice = {
  id: string;
  number: string;
  issueDate: Date | string;
  dueDate: Date | string;
  total: Value;
  paidAmount: Value;
};

export type Allocation = { invoiceId: string; amount: Decimal };

export type AllocationResult =
  { ok: true; allocations: Allocation[] } | { ok: false; message: string; invoiceId?: string };

export const outstanding = (inv: Pick<OpenInvoice, "total" | "paidAmount">) =>
  dec(inv.total).minus(dec(inv.paidAmount));

const time = (d: Date | string) => (typeof d === "string" ? d : d.toISOString());

/** Oldest first: earliest due date, then issue date, then number. */
export function sortOldestFirst<T extends OpenInvoice>(invoices: T[]): T[] {
  return [...invoices].sort(
    (a, b) =>
      time(a.dueDate).localeCompare(time(b.dueDate)) ||
      time(a.issueDate).localeCompare(time(b.issueDate)) ||
      a.number.localeCompare(b.number),
  );
}

export function totalOutstanding(invoices: OpenInvoice[]): Decimal {
  return invoices.reduce((sum, inv) => sum.plus(outstanding(inv)), new Decimal(0));
}

/** Splits a payment over the open invoices, paying off the oldest first. */
export function allocateOldestFirst(invoices: OpenInvoice[], amount: Value): AllocationResult {
  let left = dec(amount);
  if (left.lte(0)) return { ok: false, message: "Jumlah harus lebih dari 0." };
  if (left.gt(totalOutstanding(invoices))) {
    return { ok: false, message: "Jumlah melebihi total piutang customer." };
  }
  const allocations: Allocation[] = [];
  for (const inv of sortOldestFirst(invoices)) {
    if (left.lte(0)) break;
    const take = Decimal.min(left, outstanding(inv));
    if (take.lte(0)) continue;
    allocations.push({ invoiceId: inv.id, amount: take });
    left = left.minus(take);
  }
  return { ok: true, allocations };
}

/**
 * Checks a hand-made split: every invoice is open for this customer, no invoice gets more
 * than it still owes, and the parts add up to the payment. Zero lines are dropped.
 */
export function checkAllocations(
  invoices: OpenInvoice[],
  amount: Value,
  input: { invoiceId: string; amount: Value }[],
): AllocationResult {
  const byId = new Map(invoices.map((i) => [i.id, i]));
  const sums = new Map<string, Decimal>();
  for (const line of input) {
    const inv = byId.get(line.invoiceId);
    if (!inv) {
      return { ok: false, message: "Ada invoice yang sudah lunas atau bukan milik customer ini." };
    }
    const value = dec(line.amount);
    if (value.isNegative()) {
      return { ok: false, message: "Alokasi tidak boleh negatif.", invoiceId: inv.id };
    }
    const sum = (sums.get(inv.id) ?? new Decimal(0)).plus(value);
    if (sum.gt(outstanding(inv))) {
      return { ok: false, message: "Alokasi melebihi sisa tagihan invoice.", invoiceId: inv.id };
    }
    sums.set(inv.id, sum);
  }
  const allocations = [...sums]
    .filter(([, value]) => value.gt(0))
    .map(([invoiceId, value]) => ({ invoiceId, amount: value }));
  const allocated = allocations.reduce((sum, a) => sum.plus(a.amount), new Decimal(0));
  if (allocations.length === 0) {
    return { ok: false, message: "Alokasikan pembayaran ke minimal satu invoice." };
  }
  if (!allocated.eq(dec(amount))) {
    return {
      ok: false,
      message: `Total alokasi (${allocated.toString()}) harus sama dengan jumlah pembayaran.`,
    };
  }
  return { ok: true, allocations };
}

/** Invoice status from what has been paid. A cancelled invoice stays cancelled. */
export function invoiceStatusFor(
  current: InvoiceStatus,
  total: Value,
  paidAmount: Value,
): InvoiceStatus {
  if (current === "cancelled") return current;
  const paid = dec(paidAmount);
  if (paid.gte(dec(total))) return "paid";
  return paid.gt(0) ? "partial" : "unpaid";
}
