import "server-only";
import { db } from "@/lib/db";
import { invoiceSummary, terbilang } from "@/lib/print-rules";
import { getCompanySettings } from "@/lib/settings";

const lineSelect = {
  quantity: true,
  unitPrice: true,
  discount: true,
  lineTotal: true,
  product: { select: { sku: true, name: true, unit: true } },
} as const;

/** Everything printed on an invoice, or null when it doesn't exist. */
export async function getInvoicePrint(id: string) {
  const [company, invoice] = await Promise.all([
    getCompanySettings(),
    db.invoice.findUnique({
      where: { id },
      include: {
        customer: {
          select: { code: true, name: true, address: true, city: true, phone: true, npwp: true },
        },
        salesOrder: {
          select: {
            id: true,
            number: true,
            orderDate: true,
            includeTax: true,
            taxRate: true,
            subtotal: true,
            discountAmount: true,
            taxAmount: true,
            total: true,
            sales: { select: { fullName: true } },
            items: { select: lineSelect, orderBy: { id: "asc" } },
            returns: {
              where: { type: "customer", status: "completed" },
              select: { number: true },
              orderBy: { number: "asc" },
            },
          },
        },
      },
    }),
  ]);
  if (!invoice) return null;
  const so = invoice.salesOrder;
  const summary = invoiceSummary({
    lineTotals: so.items.map((i) => i.lineTotal),
    discountAmount: so.discountAmount,
    includeTax: so.includeTax,
    taxRate: so.taxRate,
    orderSubtotal: so.subtotal,
    orderTax: so.taxAmount,
    orderTotal: so.total,
    invoiceTotal: invoice.total,
    paidAmount: invoice.paidAmount,
  });
  return {
    company,
    invoice: {
      number: invoice.number,
      status: invoice.status,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      notes: invoice.notes,
      total: invoice.total,
    },
    customer: invoice.customer,
    order: { number: so.number, orderDate: so.orderDate, salesName: so.sales?.fullName ?? null },
    lines: so.items,
    returns: so.returns.map((r) => r.number),
    summary,
    inWords: terbilang(invoice.total),
  };
}

export type InvoicePrint = NonNullable<Awaited<ReturnType<typeof getInvoicePrint>>>;

/** Everything printed on a delivery note (no prices), or null when it doesn't exist. */
export async function getDeliveryNotePrint(id: string) {
  const [company, delivery] = await Promise.all([
    getCompanySettings(),
    db.delivery.findUnique({
      where: { id },
      include: {
        driver: { select: { fullName: true } },
        vehicle: { select: { plateNumber: true, name: true } },
        salesOrder: {
          select: {
            number: true,
            orderDate: true,
            customer: {
              select: { code: true, name: true, address: true, city: true, phone: true },
            },
            warehouse: { select: { name: true } },
            items: {
              select: {
                quantity: true,
                product: { select: { sku: true, name: true, unit: true } },
              },
              orderBy: { id: "asc" },
            },
          },
        },
      },
    }),
  ]);
  if (!delivery) return null;
  const so = delivery.salesOrder;
  return {
    company,
    delivery: {
      number: delivery.number,
      status: delivery.status,
      driverId: delivery.driverId,
      scheduledDate: delivery.scheduledDate,
      departedAt: delivery.departedAt,
      address: delivery.address,
      recipientName: delivery.recipientName,
      notes: delivery.notes,
    },
    driver: delivery.driver?.fullName ?? null,
    vehicle: delivery.vehicle,
    order: { number: so.number, orderDate: so.orderDate, warehouse: so.warehouse.name },
    customer: so.customer,
    lines: so.items,
  };
}

export type DeliveryNotePrint = NonNullable<Awaited<ReturnType<typeof getDeliveryNotePrint>>>;
