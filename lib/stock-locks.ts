import "server-only";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export type LockedStock = {
  id: string;
  productId: string;
  quantity: Prisma.Decimal;
  reserved: Prisma.Decimal;
};

/**
 * Locks a warehouse's stock rows for these products, creating missing rows first.
 * Rows are locked in product order, so concurrent transactions can't deadlock.
 */
export async function lockStock(tx: Tx, warehouseId: string, productIds: string[]) {
  const ids = [...new Set(productIds)].sort();
  await tx.stock.createMany({
    data: ids.map((productId) => ({ productId, warehouseId })),
    skipDuplicates: true,
  });
  const rows = await tx.$queryRaw<LockedStock[]>`
    SELECT "id", "productId", "quantity", "reserved" FROM "stocks"
    WHERE "warehouseId" = ${warehouseId}::uuid AND "productId" = ANY(${ids}::uuid[])
    ORDER BY "productId"
    FOR UPDATE`;
  return new Map(rows.map((r) => [r.productId, r]));
}
