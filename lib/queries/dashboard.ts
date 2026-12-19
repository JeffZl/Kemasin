import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { addDays, toDateColumn } from "@/lib/dates";
import { OPEN_PO_STATUSES } from "@/lib/purchase-status";

const ZERO = new Prisma.Decimal(0);
const OPEN_INVOICE = ["unpaid", "partial"] as const;
const ACTIVE_PRE_ORDER = ["confirmed", "allocated"] as const;
const OPEN_DELIVERY = ["pending", "on_the_way"] as const;

const invoiceSelect = {
  id: true,
  number: true,
  dueDate: true,
  total: true,
  paidAmount: true,
  customer: { select: { name: true } },
} as const;

/**
 * Open receivables for the day `today` (YYYY-MM-DD, WIB): totals, the oldest overdue
 * invoices, and invoices falling due within `dueSoonDays`.
 */
export async function getReceivableSummary(today: string, dueSoonDays: number, limit = 5) {
  const day = toDateColumn(today);
  const soon = addDays(day, dueSoonDays);
  const [[summary], overdue, dueSoon] = await Promise.all([
    db.$queryRaw<
      {
        open: Prisma.Decimal;
        overdue: Prisma.Decimal;
        overdueCount: number;
        dueSoon: Prisma.Decimal;
        dueSoonCount: number;
      }[]
    >`
      SELECT COALESCE(SUM("total" - "paidAmount"), 0) AS "open",
        COALESCE(SUM("total" - "paidAmount") FILTER (WHERE "dueDate" < ${today}::date), 0) AS "overdue",
        (COUNT(*) FILTER (WHERE "dueDate" < ${today}::date))::int AS "overdueCount",
        COALESCE(SUM("total" - "paidAmount") FILTER (
          WHERE "dueDate" >= ${today}::date AND "dueDate" <= ${today}::date + ${dueSoonDays}::int
        ), 0) AS "dueSoon",
        (COUNT(*) FILTER (
          WHERE "dueDate" >= ${today}::date AND "dueDate" <= ${today}::date + ${dueSoonDays}::int
        ))::int AS "dueSoonCount"
      FROM "invoices" WHERE "status" IN ('unpaid', 'partial')`,
    db.invoice.findMany({
      where: { status: { in: [...OPEN_INVOICE] }, dueDate: { lt: day } },
      orderBy: [{ dueDate: "asc" }, { number: "asc" }],
      take: limit,
      select: invoiceSelect,
    }),
    dueSoonDays > 0
      ? db.invoice.findMany({
          where: { status: { in: [...OPEN_INVOICE] }, dueDate: { gte: day, lte: soon } },
          orderBy: [{ dueDate: "asc" }, { number: "asc" }],
          take: limit,
          select: invoiceSelect,
        })
      : Promise.resolve([]),
  ]);
  const withRest = <T extends { total: Prisma.Decimal; paidAmount: Prisma.Decimal }>(i: T) => ({
    ...i,
    rest: i.total.minus(i.paidAmount),
  });
  return {
    ...summary,
    overdueInvoices: overdue.map(withRest),
    dueSoonInvoices: dueSoon.map(withRest),
  };
}

/** Products below their minimum stock, scarcest first (same rule as the stock list). */
export async function getLowStock(limit = 5) {
  const rows = await db.$queryRaw<
    {
      id: string;
      sku: string;
      name: string;
      unit: string;
      minStock: Prisma.Decimal;
      quantity: Prisma.Decimal;
      count: number;
    }[]
  >`
    SELECT p."id", p."sku", p."name", (SELECT u."name" FROM "units" u WHERE u."id" = p."unitId") AS unit, p."minStock",
      COALESCE(SUM(s."quantity"), 0) AS "quantity", (COUNT(*) OVER ())::int AS "count"
    FROM "products" p
    LEFT JOIN "stocks" s ON s."productId" = p."id"
      AND s."warehouseId" IN (SELECT "id" FROM "warehouses" WHERE "isActive")
    WHERE p."minStock" > 0
    GROUP BY p."id"
    HAVING COALESCE(SUM(s."quantity"), 0) < p."minStock"
    ORDER BY COALESCE(SUM(s."quantity"), 0) / p."minStock", p."name"
    LIMIT ${limit}`;
  return { count: rows[0]?.count ?? 0, products: rows };
}

/** POs waiting for goods: totals, how many are past their expected date, the earliest. */
export async function getOpenPurchases(today: string, limit = 5) {
  const where = { status: { in: [...OPEN_PO_STATUSES] } };
  const [summary, late, orders] = await Promise.all([
    db.purchaseOrder.aggregate({ where, _count: { _all: true }, _sum: { total: true } }),
    db.purchaseOrder.count({ where: { ...where, expectedDate: { lt: toDateColumn(today) } } }),
    db.purchaseOrder.findMany({
      where,
      orderBy: [{ expectedDate: { sort: "asc", nulls: "last" } }, { orderDate: "asc" }],
      take: limit,
      select: {
        id: true,
        number: true,
        status: true,
        expectedDate: true,
        total: true,
        supplier: { select: { name: true } },
      },
    }),
  ]);
  return { count: summary._count._all, total: summary._sum.total ?? ZERO, late, orders };
}

/** Confirmed or allocated preorders: totals, how many are past their ETA, nearest first. */
export async function getActivePreOrders(today: string, limit = 5) {
  const where = { status: { in: [...ACTIVE_PRE_ORDER] } };
  const [summary, late, orders] = await Promise.all([
    db.preOrder.aggregate({
      where,
      _count: { _all: true },
      _sum: { total: true, downPayment: true },
    }),
    db.preOrder.count({ where: { ...where, eta: { lt: toDateColumn(today) } } }),
    db.preOrder.findMany({
      where,
      orderBy: [{ eta: { sort: "asc", nulls: "last" } }, { orderDate: "asc" }],
      take: limit,
      select: {
        id: true,
        number: true,
        status: true,
        eta: true,
        total: true,
        customer: { select: { name: true } },
      },
    }),
  ]);
  return {
    count: summary._count._all,
    total: summary._sum.total ?? ZERO,
    downPayment: summary._sum.downPayment ?? ZERO,
    late,
    orders,
  };
}

/** Deliveries not yet finished; only the driver's own when `driverId` is given. */
export async function getOpenDeliveries(driverId: string | null, limit = 5) {
  const where = { status: { in: [...OPEN_DELIVERY] }, ...(driverId && { driverId }) };
  const [counts, deliveries] = await Promise.all([
    db.delivery.groupBy({ by: ["status"], where, _count: { _all: true } }),
    db.delivery.findMany({
      where,
      orderBy: [
        { status: "desc" }, // on_the_way before pending
        { scheduledDate: { sort: "asc", nulls: "last" } },
        { number: "asc" },
      ],
      take: limit,
      select: {
        id: true,
        number: true,
        status: true,
        scheduledDate: true,
        eta: true,
        address: true,
        driver: { select: { fullName: true } },
        salesOrder: { select: { number: true, customer: { select: { name: true } } } },
      },
    }),
  ]);
  const count = (s: (typeof OPEN_DELIVERY)[number]) =>
    counts.find((c) => c.status === s)?._count._all ?? 0;
  return { pending: count("pending"), onTheWay: count("on_the_way"), deliveries };
}

/** Sold orders (confirmed, shipping, completed) between two dates, end exclusive. */
export function countSoldOrders(start: Date, end: Date) {
  return db.salesOrder.count({
    where: {
      status: { in: ["confirmed", "shipping", "completed"] },
      orderDate: { gte: start, lt: end },
    },
  });
}
