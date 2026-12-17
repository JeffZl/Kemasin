import "server-only";
import { db } from "@/lib/db";
import { UNIT_LABELS } from "@/lib/product";
import { getTaxSettings } from "@/lib/settings";

/** Everything the order form needs to pick from: active records only. */
export async function getOrderFormOptions() {
  const [customers, warehouses, products, stocks, tax] = await Promise.all([
    db.customer.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, creditLimit: true, paymentTermDays: true },
    }),
    db.warehouse.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    db.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, unit: true, sellingPrice: true },
    }),
    db.stock.findMany({
      where: { warehouse: { isActive: true }, product: { isActive: true } },
      select: { productId: true, warehouseId: true, quantity: true, reserved: true },
    }),
    getTaxSettings(),
  ]);
  return {
    customers: customers.map((c) => ({ ...c, creditLimit: c.creditLimit.toString() })),
    warehouses,
    products: products.map((p) => ({
      ...p,
      unit: UNIT_LABELS[p.unit].toLowerCase(),
      sellingPrice: p.sellingPrice.toString(),
    })),
    available: Object.fromEntries(
      stocks.map((s) => [
        `${s.productId}:${s.warehouseId}`,
        s.quantity.minus(s.reserved).toString(),
      ]),
    ),
    tax,
  };
}
