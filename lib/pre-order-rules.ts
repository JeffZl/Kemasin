import Decimal from "decimal.js";
import type { PreOrderStatus } from "@/generated/prisma/enums";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type PreOrderStep = "confirm" | "allocate" | "convert" | "cancel";

const FROM: Record<PreOrderStep, readonly PreOrderStatus[]> = {
  confirm: ["draft"],
  // Stock may arrive in parts, so a confirmed preorder can be allocated more than once.
  allocate: ["confirmed"],
  convert: ["allocated"],
  cancel: ["draft", "confirmed", "allocated"],
};

export function canStep(status: PreOrderStatus, step: PreOrderStep): boolean {
  return FROM[step].includes(status);
}

export const isEditable = (status: PreOrderStatus) => status === "draft";

/** The down payment can't be negative or more than the preorder total. */
export function checkDownPayment(downPayment: Value, total: Value): string | null {
  const dp = dec(downPayment);
  if (dp.isNegative()) return "DP tidak boleh negatif.";
  if (dp.gt(dec(total))) return "DP tidak boleh melebihi total preorder.";
  return null;
}

export type AllocationLine = { itemId: string; productId: string; quantity: Decimal };

/**
 * Reserves what the warehouse has free (quantity − reserved) for each line's remaining
 * quantity. Returns the lines to reserve and whether the preorder is then fully covered.
 */
export function planAllocation(
  items: { id: string; productId: string; quantity: Value; allocatedQuantity: Value }[],
  free: Map<string, Value>,
): { ok: true; lines: AllocationLine[]; complete: boolean } | { ok: false; error: string } {
  const left = new Map([...free].map(([k, v]) => [k, Decimal.max(0, dec(v))]));
  const lines: AllocationLine[] = [];
  let complete = true;
  for (const item of items) {
    const remaining = dec(item.quantity).minus(dec(item.allocatedQuantity));
    if (remaining.lte(0)) continue;
    const available = left.get(item.productId) ?? new Decimal(0);
    const take = Decimal.min(remaining, available);
    if (take.lt(remaining)) complete = false;
    if (take.gt(0)) {
      lines.push({ itemId: item.id, productId: item.productId, quantity: take });
      left.set(item.productId, available.minus(take));
    }
  }
  if (lines.length === 0) {
    return { ok: false, error: "Belum ada stok bebas di gudang untuk dialokasikan." };
  }
  return { ok: true, lines, complete };
}

/** How much of the down payment goes to the converted order's invoice. */
export function downPaymentApplied(unallocated: Value, invoiceTotal: Value): Decimal {
  return Decimal.max(0, Decimal.min(dec(unallocated), dec(invoiceTotal)));
}
