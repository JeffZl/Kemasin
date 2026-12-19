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

/** A SQL condition keeping `col` inside the months from..to (date columns). */
function inMonths(from: Month, to: Month) {
  const start = monthDates(from).start;
  const end = monthDates(to).end;
  return (col: Prisma.Sql) => Prisma.sql`${col} >= ${start}::date AND ${col} < ${end}::date`;
}

/** Per month: sales net of finished customer returns, the returns, purchases and payments. */
export async function getMonthlyFigures(from: Month, to: Month) {
  const inRange = inMonths(from, to);
  const [sales, customerReturns, purchases, collected] = await Promise.all([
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
  ]);
  const sold = byMonth(sales);
  const returned = byMonth(customerReturns);
  const bought = byMonth(purchases);
  const paid = byMonth(collected);
  return listMonths(from, to).map((m) => {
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
}

/** Best-selling products by line value (after line discount, before PPN). */
export async function getTopProducts(from: Month, to: Month, limit = 10) {
  const inRange = inMonths(from, to);
  const rows = await db.$queryRaw<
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
    SELECT p."id", p."sku", p."name", (SELECT u."name" FROM "units" u WHERE u."id" = p."unitId") AS unit,
      SUM(i."quantity") AS quantity, SUM(i."lineTotal") AS amount,
      COUNT(DISTINCT so."id") AS orders
    FROM "sales_order_items" i
    JOIN "sales_orders" so ON so."id" = i."salesOrderId"
    JOIN "products" p ON p."id" = i."productId"
    WHERE so."status" IN ${SOLD} AND ${inRange(Prisma.sql`so."orderDate"`)}
    GROUP BY p."id" ORDER BY amount DESC LIMIT ${limit}`;
  return rows.map((p) => ({ ...p, orders: Number(p.orders) }));
}

/** Customers by sales net of their finished returns. */
export async function getTopCustomers(from: Month, to: Month, limit = 10) {
  const inRange = inMonths(from, to);
  const rows = await db.$queryRaw<
    { id: string; name: string; orders: bigint; amount: Prisma.Decimal }[]
  >`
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
    ORDER BY amount DESC LIMIT ${limit}`;
  return rows.map((c) => ({ ...c, orders: Number(c.orders) }));
}

/** Sales people by sales net of finished returns on their orders. */
export async function getTopSales(from: Month, to: Month, limit = 10) {
  const inRange = inMonths(from, to);
  const rows = await db.$queryRaw<
    { id: string; name: string; orders: bigint; amount: Prisma.Decimal }[]
  >`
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
    ORDER BY amount DESC LIMIT ${limit}`;
  return rows.map((t) => ({ ...t, orders: Number(t.orders) }));
}

async function getReturnSummary(from: Month, to: Month) {
  const returns = await db.return.groupBy({
    by: ["type", "status"],
    where: { returnDate: { gte: monthDates(from).start, lt: monthDates(to).end } },
    _count: { _all: true },
    _sum: { totalAmount: true },
  });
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
  return { customer: returnsOf("customer"), supplier: returnsOf("supplier") };
}

/** Everything the report page shows for a range of months. */
export async function getReport(from: Month, to: Month) {
  const [months, products, customers, team, returns] = await Promise.all([
    getMonthlyFigures(from, to),
    getTopProducts(from, to),
    getTopCustomers(from, to),
    getTopSales(from, to),
    getReturnSummary(from, to),
  ]);
  const total = (pick: (m: (typeof months)[number]) => Prisma.Decimal) =>
    months.reduce((s, m) => s.plus(pick(m)), ZERO);
  return {
    months,
    totals: {
      sales: total((m) => m.sales),
      purchases: total((m) => m.purchases),
      collected: total((m) => m.collected),
      returns: total((m) => m.returns),
    },
    products,
    customers,
    team,
    returns,
  };
}
