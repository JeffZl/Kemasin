import Decimal from "decimal.js";
import type { PurchaseOrderStatus } from "@/generated/prisma/enums";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type PurchaseOrderStep = "order" | "complete" | "cancel";

const FROM: Record<PurchaseOrderStep, readonly PurchaseOrderStatus[]> = {
  order: ["draft"],
  // Closing a partly received PO gives up on the rest; a fully received one is just closed.
  complete: ["partially_received", "received"],
  // Once goods are in, the PO can only be closed (and goods sent back through a return).
  cancel: ["draft", "ordered"],
};

export const STEP_TARGET: Record<PurchaseOrderStep, PurchaseOrderStatus> = {
  order: "ordered",
  complete: "completed",
  cancel: "cancelled",
};

export function canStep(status: PurchaseOrderStatus, step: PurchaseOrderStep): boolean {
  return FROM[step].includes(status);
}

export const isEditable = (status: PurchaseOrderStatus) => status === "draft";

/** Goods can be received while the PO is with the supplier. */
export const canReceive = (status: PurchaseOrderStatus) =>
  status === "ordered" || status === "partially_received";

export type ReceiptLine = { itemId: string; quantity: Decimal };

export type ReceiptPlan =
  | { ok: true; lines: ReceiptLine[]; fullyReceived: boolean }
  | { ok: false; message: string; itemId?: string };

/**
 * Checks a receipt against the PO lines: every line belongs to the PO, nothing exceeds
 * what is still outstanding, and at least one line has a quantity. Lines left at 0 are
 * dropped. `fullyReceived` says whether the PO has nothing outstanding afterwards.
 */
export function planReceipt(
  items: { id: string; quantity: Value; receivedQuantity: Value }[],
  input: { itemId: string; quantity: Value }[],
): ReceiptPlan {
  const byId = new Map(items.map((i) => [i.id, i]));
  const receiving = new Map<string, Decimal>();
  for (const line of input) {
    const item = byId.get(line.itemId);
    if (!item) return { ok: false, message: "Ada baris yang bukan bagian dari PO ini." };
    const qty = dec(line.quantity);
    if (qty.isNegative()) {
      return { ok: false, message: "Jumlah diterima tidak boleh negatif.", itemId: item.id };
    }
    const total = (receiving.get(item.id) ?? new Decimal(0)).plus(qty);
    const outstanding = dec(item.quantity).minus(dec(item.receivedQuantity));
    if (total.gt(outstanding)) {
      return {
        ok: false,
        message: `Melebihi sisa pesanan (sisa ${outstanding.toString()}).`,
        itemId: item.id,
      };
    }
    receiving.set(item.id, total);
  }

  const lines = [...receiving]
    .filter(([, qty]) => qty.gt(0))
    .map(([itemId, quantity]) => ({ itemId, quantity }));
  if (lines.length === 0) {
    return { ok: false, message: "Isi jumlah diterima minimal di satu baris." };
  }
  const fullyReceived = items.every((item) =>
    dec(item.receivedQuantity)
      .plus(receiving.get(item.id) ?? 0)
      .gte(dec(item.quantity)),
  );
  return { ok: true, lines, fullyReceived };
}
