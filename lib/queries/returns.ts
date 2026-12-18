import "server-only";
import Decimal from "decimal.js";
import { db } from "@/lib/db";
import { UNIT_LABELS } from "@/lib/product";
import { returnedQuantities } from "@/lib/returns";
import { formatDate } from "@/lib/utils";

const RECENT = 200;

/** Documents a return can start from: finished orders, or POs with goods received. */
export async function getReturnSources(type: "customer" | "supplier") {
  if (type === "customer") {
    const orders = await db.salesOrder.findMany({
      where: { status: "completed" },
      orderBy: [{ orderDate: "desc" }, { number: "desc" }],
      take: RECENT,
      select: { id: true, number: true, orderDate: true, customer: { select: { name: true } } },
    });
    return orders.map((o) => ({
      id: o.id,
      label: `${o.number} · ${o.customer.name} · ${formatDate(o.orderDate)}`,
    }));
  }
  const orders = await db.purchaseOrder.findMany({
    where: { status: { in: ["partially_received", "received", "completed"] } },
    orderBy: [{ orderDate: "desc" }, { number: "desc" }],
    take: RECENT,
    select: { id: true, number: true, orderDate: true, supplier: { select: { name: true } } },
  });
  return orders.map((o) => ({
    id: o.id,
    label: `${o.number} · ${o.supplier.name} · ${formatDate(o.orderDate)}`,
  }));
}

type Line = { productId: string; quantity: Decimal; lineTotal: Decimal; product: Product };
type Product = { name: string; sku: string; unit: keyof typeof UNIT_LABELS };

/** The source document's lines with what is still returnable, or null if not eligible. */
export async function getReturnLines(type: "customer" | "supplier", id: string) {
  const productSelect = { select: { name: true, sku: true, unit: true } } as const;
  let header: { number: string; party: string; warehouse: string } | null = null;
  let lines: Line[] = [];
  let returned: Map<string, { toString(): string }>;

  if (type === "customer") {
    const order = await db.salesOrder.findFirst({
      where: { id, status: "completed" },
      select: {
        number: true,
        customer: { select: { name: true } },
        warehouse: { select: { name: true } },
        items: {
          orderBy: { id: "asc" },
          select: { productId: true, quantity: true, lineTotal: true, product: productSelect },
        },
      },
    });
    if (!order) return null;
    header = { number: order.number, party: order.customer.name, warehouse: order.warehouse.name };
    lines = order.items;
    returned = await returnedQuantities(db, { salesOrderId: id });
  } else {
    const order = await db.purchaseOrder.findFirst({
      where: { id, status: { in: ["partially_received", "received", "completed"] } },
      select: {
        number: true,
        supplier: { select: { name: true } },
        warehouse: { select: { name: true } },
        items: {
          orderBy: { id: "asc" },
          where: { receivedQuantity: { gt: 0 } },
          select: {
            productId: true,
            receivedQuantity: true,
            unitPrice: true,
            product: productSelect,
          },
        },
      },
    });
    if (!order) return null;
    header = { number: order.number, party: order.supplier.name, warehouse: order.warehouse.name };
    lines = order.items.map((i) => ({
      productId: i.productId,
      quantity: i.receivedQuantity,
      lineTotal: i.unitPrice.mul(i.receivedQuantity),
      product: i.product,
    }));
    returned = await returnedQuantities(db, { purchaseOrderId: id });
  }

  return {
    ...header,
    lines: lines.map((l) => {
      const left = new Decimal(l.quantity.toString()).minus(
        new Decimal((returned.get(l.productId) ?? 0).toString()),
      );
      return {
        productId: l.productId,
        name: l.product.name,
        sku: l.product.sku,
        unit: UNIT_LABELS[l.product.unit].toLowerCase(),
        quantity: l.quantity.toString(),
        returnable: Decimal.max(0, left).toString(),
        unitValue: new Decimal(l.lineTotal.toString()).div(l.quantity.toString()).toFixed(2),
      };
    }),
  };
}
