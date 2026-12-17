import "server-only";
import { db } from "@/lib/db";
import { UNIT_LABELS } from "@/lib/product";
import { getTaxSettings } from "@/lib/settings";

/** Everything the PO form needs to pick from: active records only. */
export async function getPurchaseFormOptions() {
  const [suppliers, warehouses, products, tax] = await Promise.all([
    db.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, paymentTermDays: true },
    }),
    db.warehouse.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    db.product.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, unit: true, purchasePrice: true },
    }),
    getTaxSettings(),
  ]);
  return {
    suppliers,
    warehouses,
    products: products.map((p) => ({
      ...p,
      unit: UNIT_LABELS[p.unit].toLowerCase(),
      purchasePrice: p.purchasePrice.toString(),
    })),
    tax,
  };
}
