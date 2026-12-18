import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fromDateColumn } from "@/lib/dates";

/** Customers who owe something, with their open invoices oldest first. */
export async function getPaymentFormOptions() {
  const invoices = await db.invoice.findMany({
    where: { status: { in: ["unpaid", "partial"] } },
    orderBy: [{ dueDate: "asc" }, { issueDate: "asc" }, { number: "asc" }],
    select: {
      id: true,
      number: true,
      customerId: true,
      issueDate: true,
      dueDate: true,
      total: true,
      paidAmount: true,
      customer: { select: { code: true, name: true } },
    },
  });
  const customers = new Map<
    string,
    { id: string; code: string; name: string; outstanding: Prisma.Decimal }
  >();
  for (const inv of invoices) {
    const c = customers.get(inv.customerId) ?? {
      id: inv.customerId,
      ...inv.customer,
      outstanding: new Prisma.Decimal(0),
    };
    c.outstanding = c.outstanding.plus(inv.total.minus(inv.paidAmount));
    customers.set(inv.customerId, c);
  }
  return {
    customers: [...customers.values()]
      .sort((a, b) => a.name.localeCompare(b.name, "id"))
      .map((c) => ({ ...c, outstanding: c.outstanding.toString() })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      number: inv.number,
      customerId: inv.customerId,
      issueDate: fromDateColumn(inv.issueDate),
      dueDate: fromDateColumn(inv.dueDate),
      total: inv.total.toString(),
      paidAmount: inv.paidAmount.toString(),
    })),
  };
}
