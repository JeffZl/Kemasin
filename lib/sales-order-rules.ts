import Decimal from "decimal.js";
import type { Role, SalesOrderStatus } from "@/generated/prisma/enums";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type SalesOrderStep = "confirm" | "ship" | "complete" | "cancel";

const FROM: Record<SalesOrderStep, readonly SalesOrderStatus[]> = {
  confirm: ["draft"],
  ship: ["confirmed"],
  complete: ["shipping"],
  // After shipping, goods are back only through a return.
  cancel: ["draft", "confirmed"],
};

export const STEP_TARGET: Record<SalesOrderStep, SalesOrderStatus> = {
  confirm: "confirmed",
  ship: "shipping",
  complete: "completed",
  cancel: "cancelled",
};

export function canStep(status: SalesOrderStatus, step: SalesOrderStep): boolean {
  return FROM[step].includes(status);
}

export const isEditable = (status: SalesOrderStatus) => status === "draft";

export type CreditCheck =
  | { ok: true; cash: boolean }
  | { ok: false; limit: Decimal; exposure: Decimal; orderTotal: Decimal; exceededBy: Decimal };

/**
 * Open exposure (unpaid invoices + confirmed/shipping orders) plus this order must stay
 * within the limit. A limit of 0 marks a cash customer and is never blocked.
 */
export function checkCredit(limit: Value, exposure: Value, orderTotal: Value): CreditCheck {
  const l = dec(limit);
  if (l.lte(0)) return { ok: true, cash: true };
  const after = dec(exposure).plus(dec(orderTotal));
  if (after.lte(l)) return { ok: true, cash: false };
  return {
    ok: false,
    limit: l,
    exposure: dec(exposure),
    orderTotal: dec(orderTotal),
    exceededBy: after.minus(l),
  };
}

/** Only owner and admin may confirm an order over the customer's credit limit. */
export const canOverrideCredit = (role: Role) => role === "owner" || role === "admin";

export type StockShortage = { productId: string; needed: Decimal; available: Decimal };

/** Lines whose quantity exceeds available stock (quantity − reserved) in the warehouse. */
export function findShortages(
  lines: { productId: string; quantity: Value }[],
  stock: Map<string, { quantity: Value; reserved: Value }>,
): StockShortage[] {
  const needed = new Map<string, Decimal>();
  for (const line of lines) {
    needed.set(
      line.productId,
      (needed.get(line.productId) ?? new Decimal(0)).plus(dec(line.quantity)),
    );
  }
  const shortages: StockShortage[] = [];
  for (const [productId, qty] of needed) {
    const row = stock.get(productId);
    const available = row ? dec(row.quantity).minus(dec(row.reserved)) : new Decimal(0);
    if (qty.gt(available)) shortages.push({ productId, needed: qty, available });
  }
  return shortages;
}
