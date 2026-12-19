import { HandCoins } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { ExportButton } from "@/components/ui/export-button";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import { AGING_LABELS } from "@/lib/aging";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { getSalesOptions } from "@/lib/queries/customers";
import { getReceivables } from "@/lib/queries/receivables";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Piutang" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COLUMNS = [
  ["current", AGING_LABELS.current],
  ["d30", AGING_LABELS["1-30"]],
  ["d60", AGING_LABELS["31-60"]],
  ["d90", AGING_LABELS["61-90"]],
  ["d90p", AGING_LABELS["90+"]],
] as const;

export default function ReceivablesPage({ searchParams }: PageProps<"/piutang">) {
  return (
    <>
      <PageHeader
        title="Piutang"
        subtitle="Sisa tagihan customer menurut umur, dihitung dari tanggal jatuh tempo."
      />
      <Suspense fallback={<TableSkeleton />}>
        <Receivables searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Receivables({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("piutang");
  if (!allowed) return <AccessDenied what="modul Piutang" />;

  const params = await searchParams;
  const canExport = await hasPermission(user.role, "piutang", "export");
  const q = param(params, "q");
  const salesParam = param(params, "sales");
  const salesId = salesParam && UUID_RE.test(salesParam) ? salesParam : undefined;
  const overdueOnly = enumParam(params, "tempo", ["lewat"] as const) === "lewat";
  const filters = { q, salesId, overdueOnly };

  const [{ summary }, salesOptions] = await Promise.all([
    getReceivables(filters, null),
    getSalesOptions(),
  ]);
  const page = pagination(pageParam(params), summary.customers);
  const { rows } = await getReceivables(filters, page);
  const filtered = Boolean(q || salesId || overdueOnly);
  const overdue = summary.total.minus(summary.current);

  return (
    <div className="flex flex-col gap-6">
      <section
        className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6"
        aria-label="Ringkasan umur piutang"
      >
        <div className="card-stat">
          <p className="text-xs text-muted">Total piutang</p>
          <p className="mt-1 font-semibold tabular-nums" data-testid="receivable-total">
            {formatCurrency(summary.total)}
          </p>
          <p className="mt-0.5 text-xs text-muted">{formatNumber(summary.customers)} customer</p>
        </div>
        {COLUMNS.map(([key, label]) => (
          <div key={key} className="card-stat">
            <p className="text-xs text-muted">{label}</p>
            <p
              className={cn(
                "mt-1 font-semibold tabular-nums",
                key !== "current" && !summary[key].isZero() && "text-danger-text",
              )}
            >
              {formatCurrency(summary[key])}
            </p>
            {!summary.total.isZero() ? (
              <p className="mt-0.5 text-xs text-muted">
                {formatNumber(summary[key].div(summary.total).mul(100).toNumber(), {
                  maxFractionDigits: 0,
                })}
                %
              </p>
            ) : null}
          </div>
        ))}
      </section>
      {!overdue.isZero() ? (
        <p className="text-sm text-muted">
          Lewat jatuh tempo:{" "}
          <span className="font-medium text-danger-text">{formatCurrency(overdue)}</span>
        </p>
      ) : null}

      <div className="card p-0">
        <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <Suspense>
            <SearchInput placeholder="Cari customer atau kode" className="sm:max-w-xs sm:flex-1" />
            <FilterSelect
              name="sales"
              label="Filter sales"
              allLabel="Semua sales"
              options={salesOptions.map((s) => ({ value: s.id, label: s.fullName }))}
            />
            <FilterSelect
              name="tempo"
              label="Filter jatuh tempo"
              allLabel="Semua customer"
              options={[{ value: "lewat", label: "Ada yang lewat jatuh tempo" }]}
            />
          </Suspense>
          {canExport ? (
            <div className="sm:ml-auto">
              <ExportButton modul="piutang" params={params} />
            </div>
          ) : null}
        </div>
        {rows.length === 0 ? (
          <EmptyState
            icon={HandCoins}
            title={filtered ? "Tidak ada piutang yang cocok" : "Tidak ada piutang berjalan"}
            description={filtered ? "Ubah kata kunci atau filter." : undefined}
            className="border-0 shadow-none"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Sales</th>
                  {COLUMNS.map(([key, label]) => (
                    <th key={key} className="text-right">
                      {label}
                    </th>
                  ))}
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-testid="receivable-row">
                    <td>
                      <Link
                        href={`/customer/${r.id}?tab=piutang`}
                        className="font-medium text-foreground hover:text-primary-text"
                      >
                        {r.name}
                      </Link>
                      <span className="block text-xs text-muted">
                        <span className="font-mono">{r.code}</span> · {r.invoiceCount} invoice
                        {r.maxDays > 0 ? (
                          <span className="text-danger-text">
                            {" "}
                            · terlama lewat {r.maxDays} hari
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-muted">{r.salesName ?? "-"}</td>
                    {COLUMNS.map(([key]) => (
                      <td
                        key={key}
                        className={cn(
                          "text-right whitespace-nowrap tabular-nums",
                          r[key].isZero() ? "text-muted" : key !== "current" && "text-danger-text",
                        )}
                      >
                        {r[key].isZero() ? "-" : formatCurrency(r[key])}
                      </td>
                    ))}
                    <td className="text-right font-semibold whitespace-nowrap tabular-nums">
                      {formatCurrency(r.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination basePath="/piutang" params={params} {...page} />
      </div>
    </div>
  );
}
