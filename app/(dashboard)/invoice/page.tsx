import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { DateFilter } from "@/components/ui/date-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { daysOverdue } from "@/lib/aging";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { jakartaToday, toDateColumn } from "@/lib/dates";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { INVOICE_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Invoice" };

const STATUSES = ["unpaid", "partial", "paid", "cancelled"] as const;
const DUE = ["lewat", "belum"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function InvoicesPage({ searchParams }: PageProps<"/invoice">) {
  return (
    <>
      <PageHeader title="Invoice" subtitle="Dibuat otomatis saat sales order selesai." />
      <Suspense fallback={<TableSkeleton />}>
        <InvoiceList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function InvoiceList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("invoice");
  if (!allowed) return <AccessDenied what="modul Invoice" />;

  const params = await searchParams;
  const q = param(params, "q");
  const status = enumParam(params, "status", STATUSES);
  const due = enumParam(params, "tempo", DUE);
  const customerParam = param(params, "customer");
  const customerId = customerParam && UUID_RE.test(customerParam) ? customerParam : undefined;
  const from = param(params, "dari");
  const to = param(params, "sampai");
  const today = toDateColumn(jakartaToday());

  const where: Prisma.InvoiceWhereInput = {
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
      ],
    }),
    ...(customerId && { customerId }),
    ...((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))
      ? {
          issueDate: {
            ...(from && DATE_RE.test(from) && { gte: toDateColumn(from) }),
            ...(to && DATE_RE.test(to) && { lte: toDateColumn(to) }),
          },
        }
      : {}),
    AND: [
      status ? { status } : {},
      // Due filters only make sense for invoices that still owe something.
      due === "lewat" ? { status: { in: ["unpaid", "partial"] }, dueDate: { lt: today } } : {},
      due === "belum" ? { status: { in: ["unpaid", "partial"] }, dueDate: { gte: today } } : {},
    ],
  };

  const total = await db.invoice.count({ where });
  const page = pagination(pageParam(params), total);
  const invoices = await db.invoice.findMany({
    where,
    orderBy: [{ issueDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      issueDate: true,
      dueDate: true,
      status: true,
      total: true,
      paidAmount: true,
      customer: { select: { name: true } },
    },
  });
  const filtered = Boolean(q || status || due || customerId || from || to);
  const now = new Date();

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
        <Suspense>
          <SearchInput
            placeholder="Cari no. invoice atau customer"
            className="sm:max-w-xs sm:flex-1"
          />
          <FilterSelect
            name="status"
            label="Filter status"
            allLabel="Semua status"
            options={STATUSES.map((s) => ({ value: s, label: INVOICE_STATUS[s].label }))}
          />
          <FilterSelect
            name="tempo"
            label="Filter jatuh tempo"
            allLabel="Semua jatuh tempo"
            options={[
              { value: "lewat", label: "Lewat jatuh tempo" },
              { value: "belum", label: "Belum jatuh tempo" },
            ]}
          />
          <DateFilter name="dari" label="Dari" />
          <DateFilter name="sampai" label="Sampai" />
        </Suspense>
      </div>
      {invoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={filtered ? "Tidak ada invoice yang cocok" : "Belum ada invoice"}
          description={
            filtered ? "Ubah kata kunci atau filter." : "Invoice dibuat saat SO diselesaikan."
          }
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>No. invoice</th>
                <th>Tanggal</th>
                <th>Customer</th>
                <th>Jatuh tempo</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Sisa</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const open = inv.status === "unpaid" || inv.status === "partial";
                const overdue = open ? daysOverdue(inv.dueDate, now) : 0;
                return (
                  <tr key={inv.id}>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/invoice/${inv.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {inv.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(inv.issueDate)}</td>
                    <td>{inv.customer.name}</td>
                    <td
                      className={cn(
                        "whitespace-nowrap",
                        overdue > 0 ? "text-danger-text" : "text-muted",
                      )}
                    >
                      {formatDate(inv.dueDate)}
                      {overdue > 0 ? (
                        <span className="block text-xs">Lewat {overdue} hari</span>
                      ) : null}
                    </td>
                    <td>
                      <span className={cn("badge", INVOICE_STATUS[inv.status].badge)}>
                        {INVOICE_STATUS[inv.status].label}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(inv.total)}
                    </td>
                    <td className="text-right font-medium whitespace-nowrap tabular-nums">
                      {open ? formatCurrency(inv.total.minus(inv.paidAmount)) : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/invoice" params={params} {...page} />
    </div>
  );
}
