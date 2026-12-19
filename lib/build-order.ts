import "server-only";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDateColumn } from "@/lib/dates";
import { getTaxSettings } from "@/lib/settings";
import { calculateTotals } from "@/lib/tax";
import { assertQuantitiesFitUnits } from "@/lib/units";
import type { SalesOrderInput } from "@/lib/validators/sales-order";

/** The fields sales orders and preorders share. */
export type OrderInput = Pick<
  SalesOrderInput,
  "customerId" | "warehouseId" | "orderDate" | "includeTax" | "discountAmount" | "notes" | "items"
>;

/** Validates references and computes totals on the server; the browser's numbers are ignored. */
export async function buildOrder(input: OrderInput, user: CurrentUser) {
  const [customer, warehouse, products, tax] = await Promise.all([
    db.customer.findUnique({
      where: { id: input.customerId },
      select: { isActive: true, salesId: true },
    }),
    db.warehouse.findUnique({ where: { id: input.warehouseId }, select: { isActive: true } }),
    db.product.findMany({
      where: { id: { in: input.items.map((i) => i.productId) } },
      select: { id: true, isActive: true, name: true },
    }),
    getTaxSettings(),
  ]);
  if (!customer?.isActive) throw new ActionError("Customer tidak aktif. Pilih customer lain.");
  if (!warehouse?.isActive) throw new ActionError("Gudang tidak aktif. Pilih gudang lain.");
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const item of input.items) {
    const product = byId.get(item.productId);
    if (!product) throw new ActionError("Ada produk yang tidak ditemukan. Muat ulang halaman.");
    if (!product.isActive) throw new ActionError(`Produk ${product.name} sudah dinonaktifkan.`);
  }
  await assertQuantitiesFitUnits(db, input.items);

  let totals;
  try {
    totals = calculateTotals(input.items, {
      includeTax: input.includeTax,
      taxRate: tax.ppnRate,
      discountAmount: input.discountAmount,
    });
  } catch (error) {
    throw new ActionError(error instanceof Error ? error.message : "Total tidak valid.");
  }

  return {
    header: {
      customerId: input.customerId,
      warehouseId: input.warehouseId,
      // A sales person owns the orders they create; otherwise the customer's sales.
      salesId: user.role === "sales" ? user.id : customer.salesId,
      orderDate: toDateColumn(input.orderDate),
      includeTax: input.includeTax,
      taxRate: totals.taxRate.toFixed(),
      subtotal: totals.subtotal.toFixed(),
      discountAmount: totals.discountAmount.toFixed(),
      taxAmount: totals.taxAmount.toFixed(),
      total: totals.total.toFixed(),
      notes: input.notes,
    },
    items: input.items.map((item, i) => ({
      productId: item.productId,
      quantity: totals.lines[i].quantity.toFixed(),
      unitPrice: totals.lines[i].unitPrice.toFixed(),
      discount: totals.lines[i].discount.toFixed(),
      lineTotal: totals.lines[i].lineTotal.toFixed(),
    })),
  };
}
