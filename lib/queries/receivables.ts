import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { jakartaToday } from "@/lib/dates";

export type ReceivableFilters = {
  q?: string;
  salesId?: string;
  /** Only customers with at least one invoice past its due date. */
  overdueOnly?: boolean;
};

type Buckets = {
  total: Prisma.Decimal;
  current: Prisma.Decimal;
  d30: Prisma.Decimal;
  d60: Prisma.Decimal;
  d90: Prisma.Decimal;
  d90p: Prisma.Decimal;
};

export type CustomerReceivable = Buckets & {
  id: string;
  code: string;
  name: string;
  salesName: string | null;
  invoiceCount: number;
  /** Days the oldest invoice is past due (0 or less: nothing overdue). */
  maxDays: number;
};

const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/**
 * Open receivables per customer, split into aging buckets by days past the due date
 * (in WIB). Returns one page of customers plus the totals over every matching customer.
 */
export async function getReceivables(
  filters: ReceivableFilters,
  page: { skip: number; take: number } | null,
) {
  const today = jakartaToday();
  const conditions = [Prisma.sql`TRUE`];
  if (filters.q) {
    conditions.push(
      Prisma.sql`(c."name" ILIKE ${like(filters.q)} OR c."code" ILIKE ${like(filters.q)})`,
    );
  }
  if (filters.salesId) conditions.push(Prisma.sql`c."salesId" = ${filters.salesId}::uuid`);

  const grouped = Prisma.sql`
    SELECT c."id", c."code", c."name", p."fullName" AS "salesName",
      COUNT(*)::int AS "invoiceCount",
      SUM(o."rest") AS "total",
      COALESCE(SUM(o."rest") FILTER (WHERE o."days" <= 0), 0) AS "current",
      COALESCE(SUM(o."rest") FILTER (WHERE o."days" BETWEEN 1 AND 30), 0) AS "d30",
      COALESCE(SUM(o."rest") FILTER (WHERE o."days" BETWEEN 31 AND 60), 0) AS "d60",
      COALESCE(SUM(o."rest") FILTER (WHERE o."days" BETWEEN 61 AND 90), 0) AS "d90",
      COALESCE(SUM(o."rest") FILTER (WHERE o."days" > 90), 0) AS "d90p",
      MAX(o."days")::int AS "maxDays"
    FROM (
      SELECT i."customerId", i."total" - i."paidAmount" AS "rest",
        (${today}::date - i."dueDate") AS "days"
      FROM "invoices" i
      WHERE i."status" IN ('unpaid', 'partial')
    ) o
    JOIN "customers" c ON c."id" = o."customerId"
    LEFT JOIN "profiles" p ON p."id" = c."salesId"
    WHERE ${Prisma.join(conditions, " AND ")}
    GROUP BY c."id", c."code", c."name", p."fullName"
    ${filters.overdueOnly ? Prisma.sql`HAVING MAX(o."days") > 0` : Prisma.empty}`;

  const [summary] = await db.$queryRaw<(Buckets & { customers: number })[]>`
    SELECT COUNT(*)::int AS "customers",
      COALESCE(SUM("total"), 0) AS "total", COALESCE(SUM("current"), 0) AS "current",
      COALESCE(SUM("d30"), 0) AS "d30", COALESCE(SUM("d60"), 0) AS "d60",
      COALESCE(SUM("d90"), 0) AS "d90", COALESCE(SUM("d90p"), 0) AS "d90p"
    FROM (${grouped}) g`;

  const rows = page
    ? await db.$queryRaw<CustomerReceivable[]>`
        ${grouped}
        ORDER BY "total" DESC, c."name"
        LIMIT ${page.take} OFFSET ${page.skip}`
    : [];
  return { summary, rows };
}
