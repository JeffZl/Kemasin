import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import { fitsUnit, wholeNumberMessage } from "@/lib/unit-rules";

/**
 * Rejects fractional quantities for products whose unit is counted in whole numbers
 * (e.g. 2.5 pcs). Pass the transaction when inside one.
 */
export async function assertQuantitiesFitUnits(
  client: Prisma.TransactionClient,
  lines: { productId: string; quantity: { toString(): string } }[],
) {
  const fractional = lines.filter((l) => !fitsUnit(l.quantity, { allowsFraction: false }));
  if (fractional.length === 0) return;
  const products = await client.product.findMany({
    where: { id: { in: fractional.map((l) => l.productId) }, unit: { allowsFraction: false } },
    select: { id: true, name: true, unit: { select: { name: true } } },
  });
  const strict = new Map(products.map((p) => [p.id, p]));
  for (const line of fractional) {
    const product = strict.get(line.productId);
    if (product) throw new ActionError(wholeNumberMessage(product.name, product.unit.name));
  }
}
