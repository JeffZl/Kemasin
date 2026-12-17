import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Total quantity per product across active warehouses. */
export async function getStockTotals(productIds: string[]): Promise<Map<string, Prisma.Decimal>> {
  if (productIds.length === 0) return new Map();
  const rows = await db.stock.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds }, warehouse: { isActive: true } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.productId, r._sum.quantity ?? new Prisma.Decimal(0)]));
}

/** Ids of low-stock products; same rule as isLowStock() in lib/product.ts. */
export async function getLowStockProductIds(): Promise<string[]> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT p.id
    FROM products p
    LEFT JOIN stocks s ON s."productId" = p.id
      AND s."warehouseId" IN (SELECT id FROM warehouses WHERE "isActive")
    WHERE p."minStock" > 0
    GROUP BY p.id, p."minStock"
    HAVING COALESCE(SUM(s.quantity), 0) < p."minStock"
  `;
  return rows.map((r) => r.id);
}

export async function getCategoryOptions() {
  return db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
}
