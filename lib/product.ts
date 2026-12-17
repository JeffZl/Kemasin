import Decimal from "decimal.js";
import type { PlasticMaterial, ProductUnit } from "@/generated/prisma/enums";

export const PRODUCT_UNITS = [
  "pcs",
  "pack",
  "bal",
  "roll",
  "kg",
  "lusin",
  "rim",
  "karton",
] as const satisfies readonly ProductUnit[];

export const UNIT_LABELS: Record<ProductUnit, string> = {
  pcs: "Pcs",
  pack: "Pack",
  bal: "Bal",
  roll: "Roll",
  kg: "Kg",
  lusin: "Lusin",
  rim: "Rim",
  karton: "Karton",
};

export const MATERIALS = [
  "pp",
  "pe",
  "hdpe",
  "ldpe",
  "opp",
  "cpp",
  "pet",
  "lainnya",
] as const satisfies readonly PlasticMaterial[];

export const MATERIAL_LABELS: Record<PlasticMaterial, string> = {
  pp: "PP",
  pe: "PE",
  hdpe: "HDPE",
  ldpe: "LDPE",
  opp: "OPP",
  cpp: "CPP",
  pet: "PET",
  lainnya: "Lainnya",
};

export type Margin = {
  /** Selling minus purchase price, per unit. */
  profit: string;
  /** Profit as a share of the selling price, 1 decimal. Null when the selling price is 0. */
  marginPercent: number | null;
  /** Profit as a share of the purchase price, 1 decimal. Null when the purchase price is 0. */
  markupPercent: number | null;
};

function toDecimal(
  value: Decimal.Value | { toString(): string } | null | undefined,
): Decimal | null {
  if (value === null || value === undefined || value === "") return null;
  try {
    const d = new Decimal(typeof value === "object" ? value.toString() : value);
    return d.isFinite() ? d : null;
  } catch {
    return null;
  }
}

/** Margin and markup from purchase and selling price. Null if either price is not a number. */
export function calculateMargin(
  purchasePrice: Decimal.Value | { toString(): string } | null | undefined,
  sellingPrice: Decimal.Value | { toString(): string } | null | undefined,
): Margin | null {
  const buy = toDecimal(purchasePrice);
  const sell = toDecimal(sellingPrice);
  if (!buy || !sell) return null;
  const profit = sell.minus(buy);
  const percent = (base: Decimal) =>
    base.isZero()
      ? null
      : profit.div(base).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();
  return {
    profit: profit.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    marginPercent: percent(sell),
    markupPercent: percent(buy),
  };
}

/**
 * Total stock across active warehouses is below the minimum. The minimum is one number
 * per product, so it applies to the total. A minimum of 0 never counts as low.
 */
export function isLowStock(
  total: Decimal.Value | { toString(): string },
  minStock: Decimal.Value | { toString(): string },
): boolean {
  const min = toDecimal(minStock);
  const qty = toDecimal(total) ?? new Decimal(0);
  return Boolean(min && min.gt(0) && qty.lt(min));
}
