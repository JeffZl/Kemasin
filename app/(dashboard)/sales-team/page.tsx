import { Target, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { MonthNav } from "@/components/sales-team/month-nav";
import { TargetProgress } from "@/components/sales-team/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { getTeamPerformance } from "@/lib/queries/sales-team";
import {
  achievement,
  monthFromIsoDate,
  monthLabel,
  monthParam,
  parseMonth,
} from "@/lib/sales-team-rules";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Sales Team" };

export default function SalesTeamPage({ searchParams }: PageProps<"/sales-team">) {
  return (
    <>
      <PageHeader title="Sales Team" subtitle="Target bulanan, pencapaian, dan peringkat sales." />
      <Suspense fallback={<TableSkeleton />}>
        <Team searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Team({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("sales_team");
  if (!allowed) return <AccessDenied what="modul Sales Team" />;
  const params = await searchParams;
  const month = parseMonth(param(params, "bulan"), monthFromIsoDate(jakartaToday()));
  const [{ rows, totals }, canEdit] = await Promise.all([
    getTeamPerformance(month),
    hasPermission(user.role, "sales_team", "edit"),
  ]);
  const isSales = user.role === "sales";
  const reached = achievement(totals.sales, totals.target);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <MonthNav basePath="/sales-team" month={month} />
        {canEdit ? (
          <Link
            href={`/sales-team/target?bulan=${monthParam(month)}`}
            className="btn btn-secondary"
          >
            <Target aria-hidden />
            Atur target
          </Link>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Target tim" value={formatCurrency(totals.target)} />
        <Stat
          label="Penjualan bersih"
          value={formatCurrency(totals.sales)}
          note={`${formatNumber(totals.orders)} SO, setelah retur`}
          testId="team-sales"
        />
        <Stat
          label="Pencapaian tim"
          value={reached === null ? "-" : `${reached.toLocaleString("id-ID")}%`}
          note={reached === null ? "Target belum diatur" : undefined}
        />
        <Stat label="Tertagih bulan ini" value={formatCurrency(totals.collected)} />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="Belum ada sales"
          description="Tambahkan staff dengan role Sales."
        />
      ) : (
        <div className="card p-0">
          <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
            Peringkat {monthLabel(month)}
          </h2>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="w-12 text-center">#</th>
                  <th>Sales</th>
                  <th className="text-right">Target</th>
                  <th className="text-right">Penjualan</th>
                  <th>Pencapaian</th>
                  <th className="text-right">SO</th>
                  <th className="text-right">Tertagih</th>
                  <th className="text-right">Customer baru</th>
                  <th className="text-right">Piutang</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const own = r.id === user.id;
                  const canOpen = !isSales || own;
                  return (
                    <tr
                      key={r.id}
                      data-testid="ranking-row"
                      className={cn(own && "bg-primary-soft")}
                    >
                      <td className="text-center font-semibold tabular-nums">{r.rank}</td>
                      <td>
                        {canOpen ? (
                          <Link
                            href={`/sales-team/${r.id}?bulan=${monthParam(month)}`}
                            className="font-medium text-foreground hover:text-primary-text"
                          >
                            {r.fullName}
                          </Link>
                        ) : (
                          <span className="font-medium text-foreground">{r.fullName}</span>
                        )}
                        {own ? <span className="badge badge-info ml-2">Anda</span> : null}
                        {r.isActive ? null : (
                          <span className="badge badge-secondary ml-2">Nonaktif</span>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap text-muted tabular-nums">
                        {r.target.isZero() ? "-" : formatCurrency(r.target)}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(r.sales)}
                        {r.returns.isZero() ? null : (
                          <span className="block text-xs text-muted">
                            retur {formatCurrency(r.returns)}
                          </span>
                        )}
                      </td>
                      <td>
                        <TargetProgress value={r.achievement} />
                      </td>
                      <td className="text-right tabular-nums">{formatNumber(r.orders)}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(r.collected)}
                      </td>
                      <td className="text-right tabular-nums">{formatNumber(r.newCustomers)}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(r.outstanding)}
                        {r.overdue.isZero() ? null : (
                          <span className="block text-xs text-danger-text">
                            lewat tempo {formatCurrency(r.overdue)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-4 py-3 text-xs text-muted">
            Penjualan dihitung dari SO yang dikonfirmasi, dikirim, atau selesai pada bulan ini,
            dikurangi retur customer yang selesai. Piutang adalah sisa tagihan saat ini.
          </p>
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  testId,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  testId?: string;
}) {
  return (
    <div className="card-stat">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-foreground tabular-nums" data-testid={testId}>
        {value}
      </p>
      {note ? <p className="mt-0.5 text-xs text-muted">{note}</p> : null}
    </div>
  );
}
