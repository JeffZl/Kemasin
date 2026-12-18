import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { listMonths } from "@/lib/report-rules";
import { type Month, monthDates, monthParam } from "@/lib/sales-team-rules";

const ZERO = new Prisma.Decimal(0);
type ByMonth = { month: string; amount: Prisma.Decimal };
const byMonth = (rows: ByMonth[]) => new Map(rows.map((r) => [r.month, r.amount]));

/** POs that are real purchases: sent to the supplier, whether or not goods arrived yet. */
const BOUGHT = Prisma.sql`('ordered', 'partially_received', 'received', 'completed')`;
const SOLD = Prisma.sql`('confirmed', 'shipping', 'completed')`;

/**
 * Everything the report page shows for a range of months: monthly sales (net of finished
 * customer returns), purchases and collections; top products, customers and sales; and
 * returns by type.
 */
export async function getReport(from: Month, to: Month) {
  const start = monthDates(from).start;
  const end = monthDates(to).end;
  const inRange = (col: Prisma.Sql) =>
    Prisma.sql`${col} >= ${start}::date AND ${col} < ${end}::date`;

  const [sales, customerReturns, purchases, collected, products, customers, team, returns] =
    await Promise.all([
      db.$queryRaw<ByMonth[]>`
        SELECT to_char("orderDate", 'YYYY-MM') AS month, SUM("total") AS amount
        FROM "sales_orders" WHERE "status" IN ${SOLD} AND ${inRange(Prisma.sql`"orderDate"`)}
        GROUP BY 1`,
      db.$queryRaw<ByMonth[]>`
        SELECT to_char("returnDate", 'YYYY-MM') AS month, SUM("totalAmount") AS amount
        FROM "returns" WHERE "type" = 'customer' AND "status" = 'completed'
          AND ${inRange(Prisma.sql`"returnDate"`)}
        GROUP BY 1`,
      db.$queryRaw<ByMonth[]>`
        SELECT to_char("orderDate", 'YYYY-MM') AS month, SUM("total") AS amount
        FROM "purchase_orders" WHERE "status" IN ${BOUGHT} AND ${inRange(Prisma.sql`"orderDate"`)}
        GROUP BY 1`,
      db.$queryRaw<ByMonth[]>`
        SELECT to_char("paymentDate", 'YYYY-MM') AS month, SUM("amount") AS amount
        FROM "payments" WHERE ${inRange(Prisma.sql`"paymentDate"`)}
        GROUP BY 1`,
      db.$queryRaw<
        {
          id: string;
          sku: string;
          name: string;
          unit: string;
          quantity: Prisma.Decimal;
          amount: Prisma.Decimal;
          orders: bigint;
        }[]
      >`
        SELECT p."id", p."sku", p."name", p."unit"::text AS unit,
          SUM(i."quantity") AS quantity, SUM(i."lineTotal") AS amount,
          COUNT(DISTINCT so."id") AS orders
        FROM "sales_order_items" i
        JOIN "sales_orders" so ON so."id" = i."salesOrderId"
        JOIN "products" p ON p."id" = i."productId"
        WHERE so."status" IN ${SOLD} AND ${inRange(Prisma.sql`so."orderDate"`)}
        GROUP BY p."id" ORDER BY amount DESC LIMIT 10`,
      db.$queryRaw<{ id: string; name: string; orders: bigint; amount: Prisma.Decimal }[]>`
        WITH sold AS (
          SELECT "customerId", COUNT(*) AS orders, SUM("total") AS amount FROM "sales_orders"
          WHERE "status" IN ${SOLD} AND ${inRange(Prisma.sql`"orderDate"`)}
          GROUP BY 1
        ), returned AS (
          SELECT "customerId", SUM("totalAmount") AS amount FROM "returns"
          WHERE "type" = 'customer' AND "status" = 'completed' AND ${inRange(Prisma.sql`"returnDate"`)}
          GROUP BY 1
        )
        SELECT c."id", c."name", s.orders, s.amount - COALESCE(r.amount, 0) AS amount
        FROM sold s JOIN "customers" c ON c."id" = s."customerId"
        LEFT JOIN returned r ON r."customerId" = s."customerId"
        ORDER BY amount DESC LIMIT 10`,
      db.$queryRaw<{ id: string; name: string; orders: bigint; amount: Prisma.Decimal }[]>`
        WITH sold AS (
          SELECT "salesId", COUNT(*) AS orders, SUM("total") AS amount FROM "sales_orders"
          WHERE "status" IN ${SOLD} AND "salesId" IS NOT NULL AND ${inRange(Prisma.sql`"orderDate"`)}
          GROUP BY 1
        ), returned AS (
          SELECT so."salesId", SUM(r."totalAmount") AS amount
          FROM "returns" r JOIN "sales_orders" so ON so."id" = r."salesOrderId"
          WHERE r."type" = 'customer' AND r."status" = 'completed'
            AND ${inRange(Prisma.sql`r."returnDate"`)}
          GROUP BY 1
        )
        SELECT p."id", p."fullName" AS name, s.orders, s.amount - COALESCE(r.amount, 0) AS amount
        FROM sold s JOIN "profiles" p ON p."id" = s."salesId"
        LEFT JOIN returned r ON r."salesId" = s."salesId"
        ORDER BY amount DESC LIMIT 10`,
      db.return.groupBy({
        by: ["type", "status"],
        where: { returnDate: { gte: start, lt: end } },
        _count: { _all: true },
        _sum: { totalAmount: true },
      }),
    ]);

  const sold = byMonth(sales);
  const returned = byMonth(customerReturns);
  const bought = byMonth(purchases);
  const paid = byMonth(collected);
  const months = listMonths(from, to).map((m) => {
    const key = monthParam(m);
    return {
      ...m,
      key,
      sales: (sold.get(key) ?? ZERO).minus(returned.get(key) ?? ZERO),
      returns: returned.get(key) ?? ZERO,
      purchases: bought.get(key) ?? ZERO,
      collected: paid.get(key) ?? ZERO,
    };
  });
  const total = (pick: (m: (typeof months)[number]) => Prisma.Decimal) =>
    months.reduce((s, m) => s.plus(pick(m)), ZERO);
  const returnsOf = (type: "customer" | "supplier") => {
    const rows = returns.filter((r) => r.type === type);
    const done = rows.find((r) => r.status === "completed");
    return {
      completed: done?._count._all ?? 0,
      amount: done?._sum.totalAmount ?? ZERO,
      waiting: rows.find((r) => r.status === "draft")?._count._all ?? 0,
      rejected: rows.find((r) => r.status === "rejected")?._count._all ?? 0,
    };
  };

  return {
    months,
    totals: {
      sales: total((m) => m.sales),
      purchases: total((m) => m.purchases),
      collected: total((m) => m.collected),
      returns: total((m) => m.returns),
    },
    products: products.map((p) => ({ ...p, orders: Number(p.orders) })),
    customers: customers.map((c) => ({ ...c, orders: Number(c.orders) })),
    team: team.map((t) => ({ ...t, orders: Number(t.orders) })),
    returns: { customer: returnsOf("customer"), supplier: returnsOf("supplier") },
  };
}
