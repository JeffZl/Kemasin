import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { GroupedBarChart, seriesTitle } from "@/components/charts/grouped-bar-chart";
import { AccessDenied } from "@/components/layout/access-denied";
import { PeriodFilter } from "@/components/reports/period-filter";
import { ExportButton } from "@/components/ui/export-button";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import type { ProductUnit } from "@/generated/prisma/enums";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { UNIT_LABELS } from "@/lib/product";
import { getReport } from "@/lib/queries/reports";
import { parsePeriod } from "@/lib/report-rules";
import { monthFromIsoDate, monthLabel, monthParam, monthShortLabel } from "@/lib/sales-team-rules";
import { formatCurrency, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Laporan" };

const SERIES = ["Penjualan bersih", "Pembelian"];

export default function ReportsPage({ searchParams }: PageProps<"/laporan">) {
  return (
    <>
      <PageHeader
        title="Laporan"
        subtitle="Tren penjualan dan pembelian, serta produk, customer, dan sales teratas."
      />
      <Suspense fallback={<CardSkeleton lines={12} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Report({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("laporan");
  if (!allowed) return <AccessDenied what="modul Laporan" />;
  const params = await searchParams;
  const current = monthFromIsoDate(jakartaToday());
  const { from, to } = parsePeriod(param(params, "dari"), param(params, "sampai"), current);
  const [report, canSeeProducts, canSeeCustomers, canSeeTeam, canExport] = await Promise.all([
    getReport(from, to),
    hasPermission(user.role, "produk", "view"),
    hasPermission(user.role, "customer", "view"),
    hasPermission(user.role, "sales_team", "view"),
    hasPermission(user.role, "laporan", "export"),
  ]);
  const period =
    from.year === to.year && from.month === to.month
      ? monthLabel(from)
      : `${monthLabel(from)} – ${monthLabel(to)}`;
  const label = (m: { year: number; month: number }) =>
    from.year === to.year ? monthShortLabel(m) : `${monthShortLabel(m)} ${String(m.year).slice(2)}`;

  return (
    <div className="flex flex-col gap-6">
      <PeriodFilter from={from} to={to} current={current} />
      <div className="-mt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" data-testid="report-period">
          {period}
        </p>
        {canExport ? (
          <ExportButton
            modul="laporan"
            params={{ dari: monthParam(from), sampai: monthParam(to) }}
          />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Penjualan bersih" value={report.totals.sales} testId="total-sales" />
        <Stat label="Pembelian" value={report.totals.purchases} testId="total-purchases" />
        <Stat label="Pembayaran diterima" value={report.totals.collected} />
        <Stat label="Retur customer" value={report.totals.returns} />
      </div>

      <section className="card flex flex-col gap-4" aria-label="Tren bulanan">
        <h2 className="text-sm font-semibold text-foreground">Penjualan dan pembelian per bulan</h2>
        <GroupedBarChart
          series={SERIES}
          label="Penjualan bersih dan pembelian per bulan"
          data={report.months.map((m) => {
            const values = [Number(m.sales), Number(m.purchases)];
            return {
              key: m.key,
              label: label(m),
              title: seriesTitle(monthLabel(m), SERIES, values),
              values,
            };
          })}
        />
        <div className="overflow-x-auto">
          <table className="data-table" aria-label="Data per bulan">
            <thead>
              <tr>
                <th>Bulan</th>
                <th className="text-right">Penjualan bersih</th>
                <th className="text-right">Retur customer</th>
                <th className="text-right">Pembelian</th>
                <th className="text-right">Pembayaran diterima</th>
              </tr>
            </thead>
            <tbody>
              {report.months.map((m) => (
                <tr key={m.key} data-testid="report-month">
                  <td className="whitespace-nowrap">{monthLabel(m)}</td>
                  <Money value={m.sales} />
                  <Money value={m.returns} muted />
                  <Money value={m.purchases} />
                  <Money value={m.collected} />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-medium">
                <td>Total</td>
                <Money value={report.totals.sales} />
                <Money value={report.totals.returns} muted />
                <Money value={report.totals.purchases} />
                <Money value={report.totals.collected} />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-xs text-muted">
          Penjualan: SO dikonfirmasi, dikirim, atau selesai menurut tanggal SO, dikurangi retur
          customer yang selesai. Pembelian: PO yang sudah dipesan menurut tanggal PO. Semua nilai
          termasuk PPN.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Ranking title="Produk terlaris" empty="Belum ada penjualan produk.">
          {report.products.length === 0
            ? null
            : report.products.map((p, i) => (
                <RankRow
                  key={p.id}
                  rank={i + 1}
                  name={p.name}
                  href={canSeeProducts ? `/produk/${p.id}` : undefined}
                  detail={`${formatNumber(p.quantity, { maxFractionDigits: 3 })} ${UNIT_LABELS[p.unit as ProductUnit].toLowerCase()} · ${formatNumber(p.orders)} SO`}
                  value={p.amount}
                  testId="top-product"
                />
              ))}
        </Ranking>
        <Ranking title="Customer teratas" empty="Belum ada penjualan.">
          {report.customers.length === 0
            ? null
            : report.customers.map((c, i) => (
                <RankRow
                  key={c.id}
                  rank={i + 1}
                  name={c.name}
                  href={canSeeCustomers ? `/customer/${c.id}` : undefined}
                  detail={`${formatNumber(c.orders)} SO`}
                  value={c.amount}
                  testId="top-customer"
                />
              ))}
        </Ranking>
        <Ranking title="Sales teratas" empty="Belum ada penjualan dengan sales.">
          {report.team.length === 0
            ? null
            : report.team.map((t, i) => (
                <RankRow
                  key={t.id}
                  rank={i + 1}
                  name={t.name}
                  href={
                    canSeeTeam
                      ? `/sales-team/${t.id}?bulan=${to.year}-${String(to.month).padStart(2, "0")}`
                      : undefined
                  }
                  detail={`${formatNumber(t.orders)} SO`}
                  value={t.amount}
                  testId="top-sales"
                />
              ))}
        </Ranking>
        <section className="card flex flex-col gap-3" aria-label="Retur">
          <h2 className="text-sm font-semibold text-foreground">Retur</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["Dari customer", report.returns.customer],
                ["Ke supplier", report.returns.supplier],
              ] as const
            ).map(([name, r]) => (
              <div key={name} className="rounded-lg bg-surface-muted p-3">
                <dt className="text-xs text-muted">{name}</dt>
                <dd className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                  {formatCurrency(r.amount)}
                </dd>
                <dd className="text-xs text-muted">
                  {formatNumber(r.completed)} selesai · {formatNumber(r.waiting)} menunggu ·{" "}
                  {formatNumber(r.rejected)} ditolak
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted">
            Nilai dari retur yang selesai, menurut tanggal retur.
          </p>
        </section>
      </div>
      <p className="text-xs text-muted">
        Produk terlaris diurutkan dari nilai baris SO (setelah diskon baris, sebelum PPN).
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  testId,
}: {
  label: string;
  value: { toString(): string };
  testId?: string;
}) {
  return (
    <div className="card-stat">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums" data-testid={testId}>
        {formatCurrency(value)}
      </p>
    </div>
  );
}

function Money({ value, muted }: { value: { toString(): string }; muted?: boolean }) {
  return (
    <td className={`text-right whitespace-nowrap tabular-nums ${muted ? "text-muted" : ""}`}>
      {formatCurrency(value)}
    </td>
  );
}

function Ranking({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode;
}) {
  return (
    <section className="card flex flex-col gap-3" aria-label={title}>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {children ? (
        <ol className="flex flex-col gap-2.5 text-sm">{children}</ol>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </section>
  );
}

function RankRow({
  rank,
  name,
  href,
  detail,
  value,
  testId,
}: {
  rank: number;
  name: string;
  href?: string;
  detail: string;
  value: { toString(): string };
  testId: string;
}) {
  return (
    <li className="flex items-start justify-between gap-3" data-testid={testId}>
      <span className="flex gap-2">
        <span className="w-5 text-right text-muted tabular-nums">{rank}.</span>
        <span>
          {href ? (
            <Link href={href} className="text-foreground hover:text-primary-text">
              {name}
            </Link>
          ) : (
            <span className="text-foreground">{name}</span>
          )}
          <span className="block text-xs text-muted">{detail}</span>
        </span>
      </span>
      <span className="whitespace-nowrap tabular-nums">{formatCurrency(value)}</span>
    </li>
  );
}
