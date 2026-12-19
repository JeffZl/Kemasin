import Decimal from "decimal.js";

/** Whether this quantity is allowed in the product's unit (whole numbers unless it allows fractions). */
export function fitsUnit(
  quantity: Decimal.Value | { toString(): string },
  unit: { allowsFraction: boolean },
): boolean {
  if (unit.allowsFraction) return true;
  return new Decimal(quantity.toString()).isInteger();
}

export function wholeNumberMessage(productName: string, unitName: string) {
  return `${productName}: jumlah dalam ${unitName.toLowerCase()} harus bilangan bulat.`;
}
