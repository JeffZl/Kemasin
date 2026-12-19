import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Active sales staff, plus `includeId` (e.g. a deactivated sales still assigned). */
/** Active segments in tab order, plus `keepId` (the customer's segment) even if inactive. */
export async function getSegmentOptions(keepId?: string) {
  return db.customerSegment.findMany({
    where: { OR: [{ isActive: true }, ...(keepId ? [{ id: keepId }] : [])] },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, color: true },
  });
}

export async function getSalesOptions(includeId?: string | null) {
  return db.profile.findMany({
    where: {
      OR: [{ role: "sales", isActive: true }, ...(includeId ? [{ id: includeId }] : [])],
    },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, isActive: true },
  });
}

const OPEN_INVOICE: Prisma.InvoiceWhereInput = { status: { in: ["unpaid", "partial"] } };

/** Unpaid invoice balance per customer. */
export async function getOutstanding(customerIds: string[]): Promise<Map<string, Prisma.Decimal>> {
  if (customerIds.length === 0) return new Map();
  const rows = await db.invoice.groupBy({
    by: ["customerId"],
    where: { customerId: { in: customerIds }, ...OPEN_INVOICE },
    _sum: { total: true, paidAmount: true },
  });
  return new Map(
    rows.map((r) => [
      r.customerId,
      (r._sum.total ?? new Prisma.Decimal(0)).minus(r._sum.paidAmount ?? 0),
    ]),
  );
}

/**
 * What a customer owes or has on order: unpaid invoices plus confirmed/shipping sales
 * orders not yet invoiced. The credit limit is checked against this (Phase 5 SO).
 */
export async function getCreditExposure(
  customerId: string,
  client: Pick<PrismaClient, "invoice" | "salesOrder"> = db,
) {
  const [invoices, orders] = await Promise.all([
    client.invoice.aggregate({
      where: { customerId, ...OPEN_INVOICE },
      _sum: { total: true, paidAmount: true },
    }),
    client.salesOrder.aggregate({
      where: { customerId, status: { in: ["confirmed", "shipping"] } },
      _sum: { total: true },
    }),
  ]);
  const outstanding = (invoices._sum.total ?? new Prisma.Decimal(0)).minus(
    invoices._sum.paidAmount ?? 0,
  );
  const openOrders = orders._sum.total ?? new Prisma.Decimal(0);
  return { outstanding, openOrders, total: outstanding.plus(openOrders) };
}
