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

/** Every custom product field in form order, with its category name. */
export async function getProductFields() {
  return db.productField.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      options: true,
      suffix: true,
      required: true,
      categoryId: true,
      isActive: true,
      category: { select: { name: true } },
    },
  });
}

/** Active units for a product form, plus `keepId` (the product's unit) even if inactive. */
export async function getUnitOptions(keepId?: string) {
  return db.unit.findMany({
    where: { OR: [{ isActive: true }, ...(keepId ? [{ id: keepId }] : [])] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
