import Decimal from "decimal.js";

/** Indonesian PPN rate used when no setting exists (effective rate for non-luxury goods). */
export const DEFAULT_PPN_RATE = 11;

export type LineInput = {
  quantity: Decimal.Value;
  unitPrice: Decimal.Value;
  /** Discount amount for the whole line (not per unit). */
  discount?: Decimal.Value;
};

export type LineResult = {
  quantity: Decimal;
  unitPrice: Decimal;
  discount: Decimal;
  lineTotal: Decimal;
};

export type DocumentTotals = {
  lines: LineResult[];
  subtotal: Decimal;
  discountAmount: Decimal;
  taxRate: Decimal;
  taxAmount: Decimal;
  total: Decimal;
};

const money = (d: Decimal) => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

/**
 * Totals for SO, PO and preorder documents. Always computed on the server.
 * lineTotal = qty × price − line discount; tax applies after the document discount.
 */
export function calculateTotals(
  items: LineInput[],
  options: { includeTax: boolean; taxRate: Decimal.Value; discountAmount?: Decimal.Value },
): DocumentTotals {
  const lines = items.map((item) => {
    const quantity = new Decimal(item.quantity);
    const unitPrice = new Decimal(item.unitPrice);
    const discount = new Decimal(item.discount ?? 0);
    if (quantity.lte(0)) throw new Error("Jumlah harus lebih dari 0.");
    if (unitPrice.lt(0)) throw new Error("Harga tidak boleh negatif.");
    if (discount.lt(0)) throw new Error("Diskon tidak boleh negatif.");
    const gross = quantity.mul(unitPrice);
    if (discount.gt(gross)) throw new Error("Diskon melebihi nilai baris.");
    return { quantity, unitPrice, discount, lineTotal: money(gross.minus(discount)) };
  });

  const subtotal = lines.reduce((sum, l) => sum.plus(l.lineTotal), new Decimal(0));
  const discountAmount = money(new Decimal(options.discountAmount ?? 0));
  if (discountAmount.lt(0) || discountAmount.gt(subtotal)) {
    throw new Error("Diskon dokumen tidak valid.");
  }

  const taxRate = options.includeTax ? new Decimal(options.taxRate) : new Decimal(0);
  const taxable = subtotal.minus(discountAmount);
  const taxAmount = money(taxable.mul(taxRate).div(100));

  return {
    lines,
    subtotal,
    discountAmount,
    taxRate,
    taxAmount,
    total: taxable.plus(taxAmount),
  };
}
