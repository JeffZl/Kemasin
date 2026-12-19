import "server-only";
import { db } from "@/lib/db";
import type { ExcelSheet } from "@/lib/excel-sheet";
import {
  customerFilter,
  invoiceFilter,
  paymentFilter,
  productFilter,
  purchaseOrderFilter,
  receivableFilter,
  salesOrderFilter,
  stockFilter,
} from "@/lib/list-filters";
import type { SearchParams } from "@/lib/list-params";
import { PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import type { Action, Module } from "@/lib/permissions";
import { isLowStock } from "@/lib/product";
import { PURCHASE_ORDER_STATUS } from "@/lib/purchase-status";
import { asAttributes } from "@/lib/product-field-rules";
import { getProductFields, getStockTotals } from "@/lib/queries/products";
import { getReceivables } from "@/lib/queries/receivables";
import { getReport } from "@/lib/queries/reports";
import { param } from "@/lib/list-params";
import { parsePeriod } from "@/lib/report-rules";
import { INVOICE_STATUS, SALES_ORDER_STATUS } from "@/lib/sales-status";
import { monthFromIsoDate, monthLabel, monthParam } from "@/lib/sales-team-rules";
import { jakartaToday } from "@/lib/dates";

/** More rows than this is refused: narrow the filter instead. */
export const MAX_EXPORT_ROWS = 10_000;

export class ExportTooLargeError extends Error {}

function checkSize(count: number) {
  if (count > MAX_EXPORT_ROWS) throw new ExportTooLargeError();
}

type Context = {
  params: SearchParams;
  /** Whether the user may do `action` in `module` (the route passes the real check). */
  can: (module: Module, action: Action) => Promise<boolean>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each sheet has its own row type
type Sheets = ExcelSheet<any>[];

export type ExportSpec = {
  /** Whose `export` permission is needed. */
  module: Module;
  /** File name without date and extension. */
  file: string;
  build: (ctx: Context) => Promise<Sheets>;
};

const yesNo = (v: boolean) => (v ? "Ya" : "Tidak");
const activeLabel = (v: boolean) => (v ? "Aktif" : "Nonaktif");

export const EXPORTS: Record<string, ExportSpec> = {
  produk: {
    module: "produk",
    file: "produk",
    async build({ params, can }) {
      // Purchase prices are shown only to those who may edit products, as on the list.
      const [{ where }, canSeeCost, fields] = await Promise.all([
        productFilter(params),
        can("produk", "edit"),
        getProductFields(),
      ]);
      // One column per active custom field; numbers stay numbers, without the suffix.
      const extraColumns = fields
        .filter((f) => f.isActive)
        .map((f) => ({
          header: f.type === "number" && f.suffix ? `${f.name} (${f.suffix})` : f.name,
          width: 16,
          kind: f.type === "number" ? ("number" as const) : ("text" as const),
          value: (r: { attributes: unknown; categoryId: string }) =>
            f.categoryId === null || f.categoryId === r.categoryId
              ? asAttributes(r.attributes)[f.id]
              : null,
        }));
      checkSize(await db.product.count({ where }));
      const rows = await db.product.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        include: { category: { select: { name: true } }, unit: { select: { name: true } } },
      });
      const totals = await getStockTotals(rows.map((r) => r.id));
      type R = (typeof rows)[number];
      return [
        {
          name: "Produk",
          rows,
          columns: [
            { header: "SKU", width: 16, value: (r: R) => r.sku },
            { header: "Nama", width: 36, value: (r: R) => r.name },
            { header: "Kategori", width: 20, value: (r: R) => r.category.name },
            { header: "Satuan", width: 10, value: (r: R) => r.unit.name },
            { header: "Ukuran", width: 14, value: (r: R) => r.size },
            { header: "Spesifikasi", width: 30, value: (r: R) => r.specification },
            ...extraColumns,
            { header: "Harga jual", kind: "money", value: (r: R) => r.sellingPrice },
            ...(canSeeCost
              ? [{ header: "Harga beli", kind: "money" as const, value: (r: R) => r.purchasePrice }]
              : []),
            { header: "Stok total", kind: "number", value: (r: R) => totals.get(r.id) ?? 0 },
            { header: "Stok minimum", kind: "number", value: (r: R) => r.minStock },
            { header: "Status", width: 10, value: (r: R) => activeLabel(r.isActive) },
          ],
        },
      ];
    },
  },

  stok: {
    module: "stok",
    file: "stok",
    async build({ params }) {
      const [{ where, warehouseCode }, allWarehouses] = await Promise.all([
        stockFilter(params),
        db.warehouse.findMany({
          where: { isActive: true },
          orderBy: { code: "asc" },
          select: { id: true, code: true, name: true },
        }),
      ]);
      const warehouses = allWarehouses.filter((w) => !warehouseCode || w.code === warehouseCode);
      checkSize(await db.product.count({ where }));
      const products = await db.product.findMany({
        where,
        orderBy: { name: "asc" },
        select: {
          id: true,
          sku: true,
          name: true,
          unit: true,
          minStock: true,
          category: { select: { name: true } },
        },
      });
      const stocks = await db.stock.findMany({
        where: {
          productId: { in: products.map((p) => p.id) },
          warehouseId: { in: allWarehouses.map((w) => w.id) },
        },
        select: { productId: true, warehouseId: true, quantity: true },
      });
      const qty = new Map(
        stocks.map((s) => [`${s.productId}:${s.warehouseId}`, Number(s.quantity)]),
      );
      const at = (productId: string, warehouseId: string) =>
        qty.get(`${productId}:${warehouseId}`) ?? 0;
      const total = (productId: string) =>
        allWarehouses.reduce((sum, w) => sum + at(productId, w.id), 0);
      type R = (typeof products)[number];
      return [
        {
          name: "Stok",
          rows: products,
          columns: [
            { header: "SKU", width: 16, value: (r: R) => r.sku },
            { header: "Nama", width: 36, value: (r: R) => r.name },
            { header: "Kategori", width: 20, value: (r: R) => r.category.name },
            { header: "Satuan", width: 10, value: (r: R) => r.unit.name },
            ...warehouses.map((w) => ({
              header: w.name,
              kind: "number" as const,
              width: 14,
              value: (r: R) => at(r.id, w.id),
            })),
            ...(warehouseCode
              ? []
              : [{ header: "Total", kind: "number" as const, value: (r: R) => total(r.id) }]),
            { header: "Stok minimum", kind: "number", value: (r: R) => r.minStock },
            {
              header: "Stok rendah",
              width: 12,
              value: (r: R) => yesNo(isLowStock(total(r.id), r.minStock)),
            },
          ],
        },
      ];
    },
  },

  customer: {
    module: "customer",
    file: "customer",
    async build({ params }) {
      const { where } = customerFilter(params);
      checkSize(await db.customer.count({ where }));
      const rows = await db.customer.findMany({
        where,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        include: {
          sales: { select: { fullName: true } },
          segment: { select: { name: true } },
        },
      });
      type R = (typeof rows)[number];
      return [
        {
          name: "Customer",
          rows,
          columns: [
            { header: "Kode", width: 12, value: (r: R) => r.code },
            { header: "Nama", width: 32, value: (r: R) => r.name },
            { header: "Segmen", width: 12, value: (r: R) => r.segment.name },
            { header: "Kontak", width: 20, value: (r: R) => r.contactName },
            { header: "Telepon", width: 16, value: (r: R) => r.phone },
            { header: "Email", width: 24, value: (r: R) => r.email },
            { header: "Alamat", width: 36, value: (r: R) => r.address },
            { header: "Kota", width: 16, value: (r: R) => r.city },
            { header: "NPWP", width: 20, value: (r: R) => r.npwp },
            { header: "Sales", width: 20, value: (r: R) => r.sales?.fullName },
            { header: "Limit kredit", kind: "money", value: (r: R) => r.creditLimit },
            { header: "Tempo (hari)", kind: "integer", value: (r: R) => r.paymentTermDays },
            { header: "Status", width: 10, value: (r: R) => activeLabel(r.isActive) },
          ],
        },
      ];
    },
  },

  penjualan: {
    module: "penjualan",
    file: "penjualan",
    async build({ params }) {
      const { where } = salesOrderFilter(params);
      checkSize(await db.salesOrder.count({ where }));
      const rows = await db.salesOrder.findMany({
        where,
        orderBy: [{ orderDate: "desc" }, { number: "desc" }],
        include: {
          customer: { select: { code: true, name: true } },
          sales: { select: { fullName: true } },
          warehouse: { select: { name: true } },
        },
      });
      type R = (typeof rows)[number];
      return [
        {
          name: "Penjualan",
          rows,
          columns: [
            { header: "No. SO", width: 16, value: (r: R) => r.number },
            { header: "Tanggal", kind: "date", value: (r: R) => r.orderDate },
            { header: "Kode customer", width: 14, value: (r: R) => r.customer.code },
            { header: "Customer", width: 30, value: (r: R) => r.customer.name },
            { header: "Sales", width: 20, value: (r: R) => r.sales?.fullName },
            { header: "Gudang", width: 16, value: (r: R) => r.warehouse.name },
            { header: "Status", width: 14, value: (r: R) => SALES_ORDER_STATUS[r.status].label },
            { header: "PPN", width: 6, value: (r: R) => yesNo(r.includeTax) },
            { header: "Diskon", kind: "money", value: (r: R) => r.discountAmount },
            { header: "DPP", kind: "money", value: (r: R) => r.subtotal },
            { header: "PPN (Rp)", kind: "money", value: (r: R) => r.taxAmount },
            { header: "Total", kind: "money", value: (r: R) => r.total },
          ],
        },
      ];
    },
  },

  pembelian: {
    module: "pembelian",
    file: "pembelian",
    async build({ params }) {
      const { where } = purchaseOrderFilter(params);
      checkSize(await db.purchaseOrder.count({ where }));
      const rows = await db.purchaseOrder.findMany({
        where,
        orderBy: [{ orderDate: "desc" }, { number: "desc" }],
        include: {
          supplier: { select: { code: true, name: true } },
          warehouse: { select: { name: true } },
        },
      });
      type R = (typeof rows)[number];
      return [
        {
          name: "Pembelian",
          rows,
          columns: [
            { header: "No. PO", width: 16, value: (r: R) => r.number },
            { header: "Tanggal", kind: "date", value: (r: R) => r.orderDate },
            { header: "Kode supplier", width: 14, value: (r: R) => r.supplier.code },
            { header: "Supplier", width: 30, value: (r: R) => r.supplier.name },
            { header: "Gudang tujuan", width: 16, value: (r: R) => r.warehouse.name },
            { header: "Status", width: 16, value: (r: R) => PURCHASE_ORDER_STATUS[r.status].label },
            { header: "Perkiraan tiba", kind: "date", width: 14, value: (r: R) => r.expectedDate },
            { header: "DPP", kind: "money", value: (r: R) => r.subtotal },
            { header: "PPN (Rp)", kind: "money", value: (r: R) => r.taxAmount },
            { header: "Total", kind: "money", value: (r: R) => r.total },
          ],
        },
      ];
    },
  },

  invoice: {
    module: "invoice",
    file: "invoice",
    async build({ params }) {
      const { where } = invoiceFilter(params);
      checkSize(await db.invoice.count({ where }));
      const rows = await db.invoice.findMany({
        where,
        orderBy: [{ issueDate: "desc" }, { number: "desc" }],
        include: {
          customer: { select: { code: true, name: true } },
          salesOrder: { select: { number: true } },
        },
      });
      type R = (typeof rows)[number];
      return [
        {
          name: "Invoice",
          rows,
          columns: [
            { header: "No. invoice", width: 16, value: (r: R) => r.number },
            { header: "Tanggal", kind: "date", value: (r: R) => r.issueDate },
            { header: "Jatuh tempo", kind: "date", value: (r: R) => r.dueDate },
            { header: "Kode customer", width: 14, value: (r: R) => r.customer.code },
            { header: "Customer", width: 30, value: (r: R) => r.customer.name },
            { header: "No. SO", width: 16, value: (r: R) => r.salesOrder.number },
            { header: "Status", width: 16, value: (r: R) => INVOICE_STATUS[r.status].label },
            { header: "Total", kind: "money", value: (r: R) => r.total },
            { header: "Dibayar", kind: "money", value: (r: R) => r.paidAmount },
            {
              header: "Sisa",
              kind: "money",
              value: (r: R) => (r.status === "cancelled" ? 0 : r.total.minus(r.paidAmount)),
            },
          ],
        },
      ];
    },
  },

  pembayaran: {
    module: "pembayaran",
    file: "pembayaran",
    async build({ params }) {
      const { where } = paymentFilter(params);
      checkSize(await db.payment.count({ where }));
      const rows = await db.payment.findMany({
        where,
        orderBy: [{ paymentDate: "desc" }, { number: "desc" }],
        include: {
          customer: { select: { code: true, name: true } },
          allocations: { select: { invoice: { select: { number: true } } } },
        },
      });
      type R = (typeof rows)[number];
      return [
        {
          name: "Pembayaran",
          rows,
          columns: [
            { header: "No. pembayaran", width: 16, value: (r: R) => r.number },
            { header: "Tanggal", kind: "date", value: (r: R) => r.paymentDate },
            { header: "Kode customer", width: 14, value: (r: R) => r.customer.code },
            { header: "Customer", width: 30, value: (r: R) => r.customer.name },
            { header: "Metode", width: 12, value: (r: R) => PAYMENT_METHOD_LABELS[r.method] },
            { header: "Referensi", width: 18, value: (r: R) => r.reference },
            {
              header: "Invoice",
              width: 30,
              value: (r: R) => r.allocations.map((a) => a.invoice.number).join(", "),
            },
            { header: "Bukti", width: 8, value: (r: R) => yesNo(Boolean(r.proofPath)) },
            { header: "Jumlah", kind: "money", value: (r: R) => r.amount },
          ],
        },
      ];
    },
  },

  piutang: {
    module: "piutang",
    file: "piutang",
    async build({ params }) {
      const filters = receivableFilter(params);
      const { summary } = await getReceivables(filters, null);
      checkSize(summary.customers);
      const { rows } = await getReceivables(filters, { skip: 0, take: MAX_EXPORT_ROWS });
      type R = (typeof rows)[number];
      return [
        {
          name: `Piutang ${jakartaToday()}`,
          rows,
          columns: [
            { header: "Kode", width: 12, value: (r: R) => r.code },
            { header: "Customer", width: 30, value: (r: R) => r.name },
            { header: "Sales", width: 20, value: (r: R) => r.salesName },
            {
              header: "Jumlah invoice",
              kind: "integer",
              width: 14,
              value: (r: R) => r.invoiceCount,
            },
            { header: "Total piutang", kind: "money", value: (r: R) => r.total },
            { header: "Belum jatuh tempo", kind: "money", width: 18, value: (r: R) => r.current },
            { header: "1–30 hari", kind: "money", value: (r: R) => r.d30 },
            { header: "31–60 hari", kind: "money", value: (r: R) => r.d60 },
            { header: "61–90 hari", kind: "money", value: (r: R) => r.d90 },
            { header: "> 90 hari", kind: "money", value: (r: R) => r.d90p },
            {
              header: "Terlambat terlama (hari)",
              kind: "integer",
              width: 22,
              value: (r: R) => Math.max(0, r.maxDays),
            },
          ],
        },
      ];
    },
  },

  laporan: {
    module: "laporan",
    file: "laporan",
    async build({ params }) {
      const current = monthFromIsoDate(jakartaToday());
      const { from, to } = parsePeriod(param(params, "dari"), param(params, "sampai"), current);
      const report = await getReport(from, to);
      type M = (typeof report.months)[number];
      type P = (typeof report.products)[number];
      type C = (typeof report.customers)[number];
      type S = (typeof report.team)[number];
      return [
        {
          name: `Per bulan ${monthParam(from)} sd ${monthParam(to)}`,
          rows: report.months,
          columns: [
            { header: "Bulan", width: 18, value: (m: M) => monthLabel(m) },
            { header: "Penjualan bersih", kind: "money", width: 18, value: (m: M) => m.sales },
            { header: "Retur customer", kind: "money", width: 16, value: (m: M) => m.returns },
            { header: "Pembelian", kind: "money", value: (m: M) => m.purchases },
            {
              header: "Pembayaran diterima",
              kind: "money",
              width: 20,
              value: (m: M) => m.collected,
            },
          ],
        },
        {
          name: "Produk terlaris",
          rows: report.products,
          columns: [
            { header: "SKU", width: 16, value: (p: P) => p.sku },
            { header: "Produk", width: 36, value: (p: P) => p.name },
            { header: "Qty", kind: "number", value: (p: P) => p.quantity },
            { header: "Satuan", width: 10, value: (p: P) => p.unit },
            { header: "Jumlah SO", kind: "integer", value: (p: P) => p.orders },
            { header: "Nilai (sebelum PPN)", kind: "money", width: 20, value: (p: P) => p.amount },
          ],
        },
        {
          name: "Customer teratas",
          rows: report.customers,
          columns: [
            { header: "Customer", width: 32, value: (c: C) => c.name },
            { header: "Jumlah SO", kind: "integer", value: (c: C) => c.orders },
            { header: "Penjualan bersih", kind: "money", width: 18, value: (c: C) => c.amount },
          ],
        },
        {
          name: "Sales teratas",
          rows: report.team,
          columns: [
            { header: "Sales", width: 24, value: (s: S) => s.name },
            { header: "Jumlah SO", kind: "integer", value: (s: S) => s.orders },
            { header: "Penjualan bersih", kind: "money", width: 18, value: (s: S) => s.amount },
          ],
        },
      ];
    },
  },
};
