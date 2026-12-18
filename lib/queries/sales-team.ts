import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import {
  type Month,
  monthDates,
  monthInstants,
  monthParam,
  rankTeam,
  shiftMonth,
} from "@/lib/sales-team-rules";

/** Orders that count as sold: confirmed onwards, never drafts or cancelled ones. */
export const SOLD_STATUSES = ["confirmed", "shipping", "completed"] as const;

const ZERO = new Prisma.Decimal(0);
type Sum = { salesId: string; amount: Prisma.Decimal };
const toMap = (rows: Sum[]) => new Map(rows.map((r) => [r.salesId, r.amount]));

/** Finished customer returns per sales person, by return date. */
function returnsBySales(start: Date, end: Date, salesIds: string[]) {
  return db.$queryRaw<Sum[]>`
    SELECT so."salesId", SUM(r."totalAmount") AS amount
    FROM "returns" r JOIN "sales_orders" so ON so."id" = r."salesOrderId"
    WHERE r."type" = 'customer' AND r."status" = 'completed'
      AND r."returnDate" >= ${start}::date AND r."returnDate" < ${end}::date
      AND so."salesId" = ANY(${salesIds}::uuid[])
    GROUP BY so."salesId"`;
}

/**
 * The team's month: target, net sales (orders minus finished returns), orders, money
 * collected on their invoices, new customers, and what their invoices still owe today.
 * Everything is credited to the sales person on the order.
 */
export async function getTeamPerformance(m: Month) {
  const { start, end } = monthDates(m);
  const instants = monthInstants(m);
  const today = toDateColumn(jakartaToday());

  const targets = await db.salesTarget.findMany({ where: { year: m.year, month: m.month } });
  const people = await db.profile.findMany({
    where: {
      role: "sales",
      OR: [
        { isActive: true },
        { id: { in: targets.map((t) => t.salesId) } },
        {
          salesOrdersAsSales: {
            some: { orderDate: { gte: start, lt: end }, status: { in: [...SOLD_STATUSES] } },
          },
        },
      ],
    },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, isActive: true },
  });
  const ids = people.map((p) => p.id);

  const [orders, returns, collected, customers, open] = await Promise.all([
    db.salesOrder.groupBy({
      by: ["salesId"],
      where: {
        salesId: { in: ids },
        status: { in: [...SOLD_STATUSES] },
        orderDate: { gte: start, lt: end },
      },
      _sum: { total: true },
      _count: { _all: true },
    }),
    returnsBySales(start, end, ids),
    db.$queryRaw<Sum[]>`
      SELECT so."salesId", SUM(pa."amount") AS amount
      FROM "payment_allocations" pa
      JOIN "payments" p ON p."id" = pa."paymentId"
      JOIN "invoices" i ON i."id" = pa."invoiceId"
      JOIN "sales_orders" so ON so."id" = i."salesOrderId"
      WHERE p."paymentDate" >= ${start}::date AND p."paymentDate" < ${end}::date
        AND so."salesId" = ANY(${ids}::uuid[])
      GROUP BY so."salesId"`,
    db.customer.groupBy({
      by: ["salesId"],
      where: { salesId: { in: ids }, createdAt: { gte: instants.start, lt: instants.end } },
      _count: { _all: true },
    }),
    db.$queryRaw<{ salesId: string; open: Prisma.Decimal; overdue: Prisma.Decimal }[]>`
      SELECT so."salesId",
        SUM(i."total" - i."paidAmount") AS open,
        COALESCE(SUM(i."total" - i."paidAmount") FILTER (WHERE i."dueDate" < ${today}::date), 0) AS overdue
      FROM "invoices" i JOIN "sales_orders" so ON so."id" = i."salesOrderId"
      WHERE i."status" IN ('unpaid', 'partial') AND so."salesId" = ANY(${ids}::uuid[])
      GROUP BY so."salesId"`,
  ]);

  const target = new Map(targets.map((t) => [t.salesId, t.targetAmount]));
  const ordered = new Map(orders.map((o) => [o.salesId, o]));
  const returned = toMap(returns);
  const paid = toMap(collected);
  const newCustomers = new Map(customers.map((c) => [c.salesId, c._count._all]));
  const owed = new Map(open.map((o) => [o.salesId, o]));

  const rows = rankTeam(
    people.map((p) => {
      const gross = ordered.get(p.id)?._sum.total ?? ZERO;
      const returnsAmount = returned.get(p.id) ?? ZERO;
      return {
        id: p.id,
        fullName: p.fullName,
        isActive: p.isActive,
        target: target.get(p.id) ?? ZERO,
        gross,
        returns: returnsAmount,
        sales: gross.minus(returnsAmount),
        orders: ordered.get(p.id)?._count._all ?? 0,
        collected: paid.get(p.id) ?? ZERO,
        newCustomers: newCustomers.get(p.id) ?? 0,
        outstanding: owed.get(p.id)?.open ?? ZERO,
        overdue: owed.get(p.id)?.overdue ?? ZERO,
      };
    }),
  );
  const sum = (pick: (r: (typeof rows)[number]) => Prisma.Decimal) =>
    rows.reduce((s, r) => s.plus(pick(r)), ZERO);

  return {
    rows,
    totals: {
      target: sum((r) => r.target),
      sales: sum((r) => r.sales),
      collected: sum((r) => r.collected),
      orders: rows.reduce((s, r) => s + r.orders, 0),
    },
  };
}

/** Net sales and target for the `count` months ending with `last`, oldest first. */
export async function getSalesHistory(salesId: string, last: Month, count = 6) {
  const first = shiftMonth(last, -(count - 1));
  const start = monthDates(first).start;
  const end = monthDates(last).end;
  const [orders, returns, targets] = await Promise.all([
    db.$queryRaw<{ month: string; amount: Prisma.Decimal }[]>`
      SELECT to_char("orderDate", 'YYYY-MM') AS month, SUM("total") AS amount
      FROM "sales_orders"
      WHERE "salesId" = ${salesId}::uuid AND "status" IN ('confirmed', 'shipping', 'completed')
        AND "orderDate" >= ${start}::date AND "orderDate" < ${end}::date
      GROUP BY 1`,
    db.$queryRaw<{ month: string; amount: Prisma.Decimal }[]>`
      SELECT to_char(r."returnDate", 'YYYY-MM') AS month, SUM(r."totalAmount") AS amount
      FROM "returns" r JOIN "sales_orders" so ON so."id" = r."salesOrderId"
      WHERE so."salesId" = ${salesId}::uuid AND r."type" = 'customer' AND r."status" = 'completed'
        AND r."returnDate" >= ${start}::date AND r."returnDate" < ${end}::date
      GROUP BY 1`,
    db.salesTarget.findMany({
      where: {
        salesId,
        OR: Array.from({ length: count }, (_, i) => shiftMonth(first, i)),
      },
    }),
  ]);
  const ordered = new Map(orders.map((o) => [o.month, o.amount]));
  const returned = new Map(returns.map((r) => [r.month, r.amount]));
  const target = new Map(targets.map((t) => [monthParam(t), t.targetAmount]));
  return Array.from({ length: count }, (_, i) => {
    const m = shiftMonth(first, i);
    const key = monthParam(m);
    return {
      ...m,
      sales: (ordered.get(key) ?? ZERO).minus(returned.get(key) ?? ZERO),
      target: target.get(key) ?? ZERO,
    };
  });
}
