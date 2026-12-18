import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { MonthNav } from "@/components/sales-team/month-nav";
import { TargetProgress } from "@/components/sales-team/progress";
import { TargetChart } from "@/components/sales-team/target-chart";
import { CardSkeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { SOLD_STATUSES, getSalesHistory, getTeamPerformance } from "@/lib/queries/sales-team";
import {
  achievement,
  monthDates,
  monthFromIsoDate,
  monthLabel,
  monthParam,
  monthShortLabel,
  parseMonth,
} from "@/lib/sales-team-rules";
import { SALES_ORDER_STATUS } from "@/lib/sales-status";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Performa sales" };

export default function SalesPersonPage({ params, searchParams }: PageProps<"/sales-team/[id]">) {
  return (
    <div className="max-w-6xl">
      <Link href="/sales-team" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Sales Team
      </Link>
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <SalesPerson params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SalesPerson({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { user, allowed } = await checkPageAccess("sales_team");
  if (!allowed) return <AccessDenied what="modul Sales Team" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // A sales person sees only their own page.
  if (user.role === "sales" && user.id !== id) notFound();
  const person = await db.profile.findFirst({
    where: { id, role: "sales" },
    select: { fullName: true, email: true, isActive: true },
  });
  if (!person) notFound();

  const month = parseMonth(param(await searchParams, "bulan"), monthFromIsoDate(jakartaToday()));
  const { start, end } = monthDates(month);
  const [team, history, orders, canSeeOrders] = await Promise.all([
    getTeamPerformance(month),
    getSalesHistory(id, month),
    db.salesOrder.findMany({
      where: {
        salesId: id,
        status: { in: [...SOLD_STATUSES] },
        orderDate: { gte: start, lt: end },
      },
      orderBy: [{ orderDate: "desc" }, { number: "desc" }],
      select: {
        id: true,
        number: true,
        orderDate: true,
        status: true,
        total: true,
        customer: { select: { id: true, name: true } },
      },
    }),
    hasPermission(user.role, "penjualan", "view"),
  ]);
  const row = team.rows.find((r) => r.id === id);
  const key = monthParam(month);

  const byCustomer = new Map<string, { name: string; total: number; orders: number }>();
  for (const o of orders) {
    const c = byCustomer.get(o.customer.id) ?? { name: o.customer.name, total: 0, orders: 0 };
    c.total += Number(o.total);
    c.orders += 1;
    byCustomer.set(o.customer.id, c);
  }
  const topCustomers = [...byCustomer.values()].sort((a, b) => b.total - a.total).slice(0, 5);

  return (
    <>
      <PageHeader
        title={person.fullName}
        subtitle={person.email}
        actions={<MonthNav basePath={`/sales-team/${id}`} month={month} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Peringkat">{row ? `${row.rank} dari ${team.rows.length}` : "-"}</Stat>
        <Stat label="Penjualan bersih" testId="person-sales">
          {formatCurrency(row?.sales ?? 0)}
          <span className="mt-2 block text-sm font-normal">
            <TargetProgress value={row?.achievement ?? null} />
          </span>
        </Stat>
        <Stat label="Tertagih">{formatCurrency(row?.collected ?? 0)}</Stat>
        <Stat label="Piutang saat ini">
          {formatCurrency(row?.outstanding ?? 0)}
          {row && !row.overdue.isZero() ? (
            <span className="block text-xs font-normal text-danger-text">
              lewat tempo {formatCurrency(row.overdue)}
            </span>
          ) : null}
        </Stat>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <section className="card flex flex-col gap-4" aria-label="Tren 6 bulan">
          <h2 className="text-sm font-semibold text-foreground">6 bulan terakhir</h2>
          <TargetChart
            selected={key}
            data={history.map((h) => ({
              key: monthParam(h),
              label: monthShortLabel(h),
              sales: Number(h.sales),
              target: Number(h.target),
            }))}
          />
          <div className="overflow-x-auto">
            <table className="data-table" aria-label="Data tren 6 bulan">
              <thead>
                <tr>
                  <th>Bulan</th>
                  <th className="text-right">Target</th>
                  <th className="text-right">Penjualan bersih</th>
                  <th className="text-right">Pencapaian</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  const pct = achievement(h.sales, h.target);
                  return (
                    <tr key={monthParam(h)} className={cn(monthParam(h) === key && "font-medium")}>
                      <td>{monthLabel(h)}</td>
                      <td className="text-right tabular-nums">
                        {h.target.isZero() ? "-" : formatCurrency(h.target)}
                      </td>
                      <td className="text-right tabular-nums">{formatCurrency(h.sales)}</td>
                      <td className="text-right tabular-nums">
                        {pct === null ? "-" : `${pct.toLocaleString("id-ID")}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card flex flex-col gap-3" aria-label="Customer teratas">
          <h2 className="text-sm font-semibold text-foreground">Customer teratas bulan ini</h2>
          {topCustomers.length === 0 ? (
            <p className="text-sm text-muted">Belum ada penjualan bulan ini.</p>
          ) : (
            <ol className="flex flex-col gap-2 text-sm">
              {topCustomers.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between gap-3">
                  <span className="text-foreground">
                    <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>
                    {c.name}
                    <span className="block pl-5 text-xs text-muted">
                      {formatNumber(c.orders)} SO
                    </span>
                  </span>
                  <span className="tabular-nums">{formatCurrency(c.total)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <div className="card mt-6 p-0">
        <h2 className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
          Sales order {monthLabel(month)}
        </h2>
        {orders.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">Tidak ada SO bulan ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. SO</th>
                  <th>Tanggal</th>
                  <th>Customer</th>
                  <th>Status</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} data-testid="person-order">
                    <td className="whitespace-nowrap">
                      {canSeeOrders ? (
                        <Link
                          href={`/penjualan/${o.id}`}
                          className="font-mono text-xs font-medium text-primary-text hover:underline"
                        >
                          {o.number}
                        </Link>
                      ) : (
                        <span className="font-mono text-xs">{o.number}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(o.orderDate)}</td>
                    <td>{o.customer.name}</td>
                    <td>
                      <span className={cn("badge", SALES_ORDER_STATUS[o.status].badge)}>
                        {SALES_ORDER_STATUS[o.status].label}
                      </span>
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {formatCurrency(o.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({
  label,
  children,
  testId,
}: {
  label: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <div className="card-stat">
      <p className="text-sm text-muted">{label}</p>
      <div className="mt-1 text-xl font-semibold text-foreground tabular-nums" data-testid={testId}>
        {children}
      </div>
    </div>
  );
}
