import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { PAYMENT_METHODS } from "@/lib/payment-rules";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { type SearchParams, enumParam, param } from "@/lib/list-params";
import { fieldsForCategory } from "@/lib/product-field-rules";
import { getLowStockProductIds, getProductFields } from "@/lib/queries/products";

/**
 * The filters of each list page, read from its URL. The page and its Excel export use
 * the same function, so an export always contains exactly what the list shows.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const ACTIVE_STATUSES = ["aktif", "nonaktif"] as const;
export const SALES_ORDER_STATUSES = [
  "draft",
  "confirmed",
  "shipping",
  "completed",
  "cancelled",
] as const;
export const PURCHASE_ORDER_STATUSES = [
  "draft",
  "ordered",
  "partially_received",
  "received",
  "completed",
  "cancelled",
] as const;
export const INVOICE_STATUSES = ["unpaid", "partial", "paid", "cancelled"] as const;
export const INVOICE_DUE = ["lewat", "belum"] as const;

const uuidParam = (params: SearchParams, key: string) => {
  const v = param(params, key);
  return v && UUID_RE.test(v) ? v : undefined;
};

/** `{ gte, lte }` on a date column from ?dari=&sampai=, or nothing. */
function dateRange(params: SearchParams) {
  const from = param(params, "dari");
  const to = param(params, "sampai");
  const gte = from && DATE_RE.test(from) ? toDateColumn(from) : undefined;
  const lte = to && DATE_RE.test(to) ? toDateColumn(to) : undefined;
  return {
    range: gte || lte ? { ...(gte && { gte }), ...(lte && { lte }) } : undefined,
    any: Boolean(from || to),
  };
}

/** URL param of a choice-field filter on the product list. */
export const fieldParam = (fieldId: string) => `kolom-${fieldId}`;

export async function productFilter(params: SearchParams) {
  const q = param(params, "q");
  const categoryId = uuidParam(params, "kategori");
  const status = enumParam(params, "status", ACTIVE_STATUSES);
  const lowOnly = param(params, "stok") === "rendah";
  const [lowIds, fields] = await Promise.all([
    lowOnly ? getLowStockProductIds() : undefined,
    getProductFields(),
  ]);
  // Choice fields of the chosen category (or the all-category ones) filter by value.
  const choiceFields = fieldsForCategory(fields, categoryId ?? null).filter(
    (f) => f.type === "choice",
  );
  const byField = choiceFields.flatMap((f) => {
    const value = param(params, fieldParam(f.id));
    return value && f.options.includes(value)
      ? [{ attributes: { path: [f.id], equals: value } }]
      : [];
  });
  const where: Prisma.ProductWhereInput = {
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
        { specification: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(categoryId && { categoryId }),
    ...(status && { isActive: status === "aktif" }),
    ...(lowIds && { id: { in: lowIds } }),
    ...(byField.length > 0 && { AND: byField }),
  };
  return {
    where,
    choiceFields,
    filtered: Boolean(q || categoryId || status || lowOnly || byField.length > 0),
  };
}

export async function stockFilter(params: SearchParams) {
  const q = param(params, "q");
  const categoryId = uuidParam(params, "kategori");
  const warehouseCode = param(params, "gudang");
  const lowOnly = param(params, "stok") === "rendah";
  const status = enumParam(params, "status", ACTIVE_STATUSES) ?? "aktif";
  const lowIds = lowOnly ? await getLowStockProductIds() : undefined;
  const where: Prisma.ProductWhereInput = {
    isActive: status === "aktif",
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { sku: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(categoryId && { categoryId }),
    ...(lowIds && { id: { in: lowIds } }),
  };
  return { where, warehouseCode, lowOnly, status };
}

export function customerFilter(params: SearchParams) {
  const q = param(params, "q");
  const segmentId = uuidParam(params, "segmen");
  const salesParam = param(params, "sales");
  const salesId = uuidParam(params, "sales");
  const noSales = salesParam === "tanpa";
  const status = enumParam(params, "status", ACTIVE_STATUSES);
  const where: Prisma.CustomerWhereInput = {
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { code: { contains: q, mode: "insensitive" } },
        { contactName: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ],
    }),
    ...(segmentId && { segmentId }),
    ...(salesId && { salesId }),
    ...(noSales && { salesId: null }),
    ...(status && { isActive: status === "aktif" }),
  };
  return { where, filtered: Boolean(q || segmentId || salesParam || status) };
}

export function salesOrderFilter(params: SearchParams) {
  const q = param(params, "q");
  const status = enumParam(params, "status", SALES_ORDER_STATUSES);
  const salesId = uuidParam(params, "sales");
  const customerId = uuidParam(params, "customer");
  const dates = dateRange(params);
  const where: Prisma.SalesOrderWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(status && { status }),
    ...(salesId && { salesId }),
    ...(customerId && { customerId }),
    ...(dates.range && { orderDate: dates.range }),
  };
  return { where, filtered: Boolean(q || status || salesId || customerId || dates.any) };
}

export function purchaseOrderFilter(params: SearchParams) {
  const q = param(params, "q");
  const status = enumParam(params, "status", PURCHASE_ORDER_STATUSES);
  const supplierId = uuidParam(params, "supplier");
  const dates = dateRange(params);
  const where: Prisma.PurchaseOrderWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { supplier: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(status && { status }),
    ...(supplierId && { supplierId }),
    ...(dates.range && { orderDate: dates.range }),
  };
  return { where, filtered: Boolean(q || status || supplierId || dates.any) };
}

export function invoiceFilter(params: SearchParams) {
  const q = param(params, "q");
  const status = enumParam(params, "status", INVOICE_STATUSES);
  const due = enumParam(params, "tempo", INVOICE_DUE);
  const customerId = uuidParam(params, "customer");
  const dates = dateRange(params);
  const today = toDateColumn(jakartaToday());
  const where: Prisma.InvoiceWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(customerId && { customerId }),
    ...(dates.range && { issueDate: dates.range }),
    AND: [
      status ? { status } : {},
      // Due filters only make sense for invoices that still owe something.
      due === "lewat" ? { status: { in: ["unpaid", "partial"] }, dueDate: { lt: today } } : {},
      due === "belum" ? { status: { in: ["unpaid", "partial"] }, dueDate: { gte: today } } : {},
    ],
  };
  return { where, filtered: Boolean(q || status || due || customerId || dates.any) };
}

export function paymentFilter(params: SearchParams) {
  const q = param(params, "q");
  const method = enumParam(params, "metode", PAYMENT_METHODS);
  const customerId = uuidParam(params, "customer");
  const dates = dateRange(params);
  const where: Prisma.PaymentWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { reference: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(method && { method }),
    ...(customerId && { customerId }),
    ...(dates.range && { paymentDate: dates.range }),
  };
  return { where, filtered: Boolean(q || method || customerId || dates.any) };
}

export function receivableFilter(params: SearchParams) {
  return {
    q: param(params, "q"),
    salesId: uuidParam(params, "sales"),
    overdueOnly: enumParam(params, "tempo", ["lewat"] as const) === "lewat",
  };
}
