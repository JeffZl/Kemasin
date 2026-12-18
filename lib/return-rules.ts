import Decimal from "decimal.js";
import type { ReturnStatus } from "@/generated/prisma/enums";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type ReturnStep = "complete" | "reject";

export function canStep(status: ReturnStatus, step: ReturnStep): boolean {
  return status === "draft" && (step === "complete" || step === "reject");
}

/** Customer returns: good goods go back on the shelf, damaged ones are written off. */
export const RETURN_CONDITIONS = ["baik", "rusak"] as const;
export type ReturnCondition = (typeof RETURN_CONDITIONS)[number];
export const CONDITION_LABELS: Record<ReturnCondition, string> = {
  baik: "Baik, kembali ke stok",
  rusak: "Rusak, tidak masuk stok",
};
export const restocks = (condition: string | null) => condition !== "rusak";

/** Statuses that count against what can still be returned. */
export const COUNTED_RETURN_STATUSES = ["draft", "approved", "completed"] as const;

export type SourceLine = {
  productId: string;
  name: string;
  /** Sold or received quantity. */
  quantity: Value;
  /** Line total after line discount; the unit value is lineTotal / quantity. */
  lineTotal: Value;
};

export type PlannedReturnLine = {
  productId: string;
  quantity: Decimal;
  unitPrice: Decimal;
  lineTotal: Decimal;
  condition: string | null;
};

/**
 * Checks each line against what is still returnable (source quantity minus other
 * returns) and prices it at the source line's net unit value. Empty lines are skipped.
 */
export function planReturn(
  source: SourceLine[],
  returned: Map<string, Value>,
  input: { productId: string; quantity: Value; condition?: string | null }[],
): { ok: true; lines: PlannedReturnLine[]; subtotal: Decimal } | { ok: false; error: string } {
  const byProduct = new Map(source.map((s) => [s.productId, s]));
  const lines: PlannedReturnLine[] = [];
  for (const line of input) {
    const qty = dec(line.quantity);
    if (qty.lte(0)) continue;
    const src = byProduct.get(line.productId);
    if (!src) return { ok: false, error: "Ada produk yang tidak ada di dokumen asal." };
    const left = dec(src.quantity).minus(dec(returned.get(line.productId) ?? 0));
    if (qty.gt(left)) {
      return {
        ok: false,
        error: `${src.name}: melebihi jumlah yang bisa diretur (sisa ${left.toString()}).`,
      };
    }
    const unitPrice = dec(src.lineTotal).div(dec(src.quantity)).toDecimalPlaces(2);
    lines.push({
      productId: line.productId,
      quantity: qty,
      unitPrice,
      lineTotal: qty.mul(unitPrice).toDecimalPlaces(2),
      condition: line.condition ?? null,
    });
  }
  if (lines.length === 0) return { ok: false, error: "Isi jumlah retur minimal di satu baris." };
  return {
    ok: true,
    lines,
    subtotal: lines.reduce((sum, l) => sum.plus(l.lineTotal), new Decimal(0)),
  };
}

/**
 * The return's value with the document's order discount and PPN applied in the same
 * proportion: total × (returned lines / all lines).
 */
export function returnValue(linesValue: Value, documentLines: Value, documentTotal: Value) {
  const base = dec(documentLines);
  if (base.lte(0)) return new Decimal(0);
  return dec(linesValue).mul(dec(documentTotal)).div(base).toDecimalPlaces(2);
}

/** What the invoice can absorb; anything over its open balance is refunded. */
export function splitCredit(value: Value, invoiceTotal: Value, invoicePaid: Value) {
  const open = Decimal.max(0, dec(invoiceTotal).minus(dec(invoicePaid)));
  const credited = Decimal.min(dec(value), open);
  return { credited, refund: dec(value).minus(credited) };
}

/** Lowers an invoice by `credit`, keeping subtotal + tax = total in proportion. */
export function reduceInvoice(
  invoice: { subtotal: Value; taxAmount: Value; total: Value },
  credit: Value,
) {
  const total = dec(invoice.total);
  const newTotal = total.minus(dec(credit));
  const taxAmount = total.isZero()
    ? new Decimal(0)
    : dec(invoice.taxAmount).mul(newTotal).div(total).toDecimalPlaces(2);
  return { total: newTotal, taxAmount, subtotal: newTotal.minus(taxAmount) };
}
