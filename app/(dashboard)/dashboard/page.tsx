import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  Clock,
  PackageX,
  ShoppingCart,
  Target,
  Truck,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { GroupedBarChart, seriesTitle } from "@/components/charts/grouped-bar-chart";
import { AttentionItem, ListCard, ListRow, StatCard } from "@/components/dashboard/widgets";
import { TargetProgress } from "@/components/sales-team/progress";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import type { ProductUnit } from "@/generated/prisma/enums";
import { getAllowedModules, requireUser } from "@/lib/auth";
import { daysLate, greeting } from "@/lib/dashboard-rules";
import { jakartaToday } from "@/lib/dates";
import { DELIVERY_STATUS } from "@/lib/delivery-status";
import { PRE_ORDER_STATUS } from "@/lib/pre-order-status";
import { UNIT_LABELS } from "@/lib/product";
import { PURCHASE_ORDER_STATUS } from "@/lib/purchase-status";
import {
  countSoldOrders,
  getActivePreOrders,
  getLowStock,
  getOpenDeliveries,
  getOpenPurchases,
  getReceivableSummary,
} from "@/lib/queries/dashboard";
import { getMonthlyFigures, getTopCustomers, getTopProducts } from "@/lib/queries/reports";
import { getTeamPerformance } from "@/lib/queries/sales-team";
import {
  monthDates,
  monthFromIsoDate,
  monthLabel,
  monthParam,
  monthShortLabel,
  shiftMonth,
} from "@/lib/sales-team-rules";
import { getNotificationSettings } from "@/lib/settings";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

const SALES_SERIES = ["Penjualan bersih"];
const skip = <T,>(value: T) => Promise.resolve(value);

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Ringkasan usaha hari ini." />
      <Suspense fallback={<CardSkeleton lines={14} />}>
        <Dashboard />
      </Suspense>
    </>
  );
}

async function Dashboard() {
  const user = await requireUser();
  const allowed = new Set(await getAllowedModules(user.role));
  const see = (m: Parameters<typeof allowed.has>[0]) => allowed.has(m);
  const today = jakartaToday();
  const month = monthFromIsoDate(today);
  const { start, end } = monthDates(month);
  const isDriver = user.role === "driver";
  const notify = await getNotificationSettings();

  const seeSales = see("penjualan");
  const seeReceivables = see("piutang") || see("invoice");
  const seeStock = see("stok");
  const seeStockAlerts = seeStock && notify.lowStock;

  const [
    monthly,
    soldOrders,
    topProducts,
    topCustomers,
    receivables,
    lowStock,
    purchases,
    preOrders,
    deliveries,
    team,
  ] = await Promise.all([
    seeSales ? getMonthlyFigures(shiftMonth(month, -5), month) : skip(null),
    seeSales ? countSoldOrders(start, end) : skip(0),
    seeSales ? getTopProducts(month, month, 5) : skip([]),
    seeSales ? getTopCustomers(month, month, 5) : skip([]),
    seeReceivables ? getReceivableSummary(today, notify.dueSoonDays) : skip(null),
    seeStock ? getLowStock() : skip(null),
    see("pembelian") ? getOpenPurchases(today) : skip(null),
    see("preorder") ? getActivePreOrders(today) : skip(null),
    see("pengiriman") ? getOpenDeliveries(isDriver ? user.id : null) : skip(null),
    user.role === "sales" && see("sales_team") ? getTeamPerformance(month) : skip(null),
  ]);

  const thisMonth = monthly?.at(-1);
  const lastMonth = monthly?.at(-2);
  const mine = team?.rows.find((r) => r.id === user.id);
  const firstName = user.fullName.split(" ")[0];

  const attention = [
    notify.overdueInvoices && receivables && receivables.overdueCount > 0 ? (
      <AttentionItem key="overdue" icon={AlertTriangle} tone="danger" href="/piutang?tempo=lewat">
        {formatNumber(receivables.overdueCount)} invoice lewat jatuh tempo, total{" "}
        <strong className="tabular-nums">{formatCurrency(receivables.overdue)}</strong>
      </AttentionItem>
    ) : null,
    notify.dueSoonDays > 0 && receivables && receivables.dueSoonCount > 0 ? (
      <AttentionItem key="soon" icon={CalendarClock} tone="warning" href="/invoice?status=unpaid">
        {formatNumber(receivables.dueSoonCount)} invoice jatuh tempo dalam {notify.dueSoonDays}{" "}
        hari, total <strong className="tabular-nums">{formatCurrency(receivables.dueSoon)}</strong>
      </AttentionItem>
    ) : null,
    seeStockAlerts && lowStock && lowStock.count > 0 ? (
      <AttentionItem key="stock" icon={PackageX} tone="warning" href="/stok?stok=rendah">
        {formatNumber(lowStock.count)} produk di bawah stok minimum
      </AttentionItem>
    ) : null,
    purchases && purchases.late > 0 ? (
      <AttentionItem key="po" icon={Clock} tone="info" href="/pembelian">
        {formatNumber(purchases.late)} PO melewati tanggal perkiraan tiba
      </AttentionItem>
    ) : null,
    preOrders && preOrders.late > 0 ? (
      <AttentionItem key="pre" icon={Clock} tone="info" href="/preorder">
        {formatNumber(preOrders.late)} preorder melewati ETA
      </AttentionItem>
    ) : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <p className="-mt-2 text-sm text-muted" data-testid="greeting">
        <span className="font-medium text-foreground">
          {greeting()}, {firstName}.
        </span>{" "}
        {formatDate(today, "long")}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {mine ? (
          <StatCard
            label="Target saya bulan ini"
            icon={Target}
            href={`/sales-team/${user.id}?bulan=${monthParam(month)}`}
            value={formatCurrency(mine.sales)}
            note={<TargetProgress value={mine.achievement} />}
            testId="stat-my-target"
          />
        ) : null}
        {thisMonth ? (
          <StatCard
            label={`Penjualan ${monthLabel(month)}`}
            icon={ShoppingCart}
            href="/penjualan"
            value={formatCurrency(thisMonth.sales)}
            testId="stat-sales"
            note={
              <>
                {formatNumber(soldOrders)} SO
                {lastMonth ? ` · bulan lalu ${formatCurrency(lastMonth.sales)}` : null}
              </>
            }
          />
        ) : null}
        {receivables ? (
          <StatCard
            label="Piutang berjalan"
            icon={Wallet}
            href={see("piutang") ? "/piutang" : "/invoice"}
            value={formatCurrency(receivables.open)}
            tone={receivables.overdueCount > 0 ? "danger" : "default"}
            testId="stat-receivables"
            note={
              receivables.overdueCount > 0 ? (
                <span className="text-danger-text">
                  {formatCurrency(receivables.overdue)} lewat tempo
                </span>
              ) : (
                "Tidak ada yang lewat tempo"
              )
            }
          />
        ) : null}
        {purchases ? (
          <StatCard
            label="Pembelian aktif"
            icon={ClipboardList}
            href="/pembelian"
            value={`${formatNumber(purchases.count)} PO`}
            note={`${formatCurrency(purchases.total)} menunggu barang`}
            testId="stat-purchases"
          />
        ) : null}
        {lowStock ? (
          <StatCard
            label="Stok rendah"
            icon={PackageX}
            href="/stok?stok=rendah"
            value={`${formatNumber(lowStock.count)} produk`}
            tone={lowStock.count > 0 ? "warning" : "default"}
            note="Di bawah stok minimum"
            testId="stat-low-stock"
          />
        ) : null}
        {preOrders ? (
          <StatCard
            label="Preorder aktif"
            icon={CalendarClock}
            href="/preorder"
            value={`${formatNumber(preOrders.count)} preorder`}
            note={`DP diterima ${formatCurrency(preOrders.downPayment)}`}
            testId="stat-preorders"
          />
        ) : null}
        {deliveries ? (
          <StatCard
            label={isDriver ? "Pengiriman saya" : "Pengiriman berjalan"}
            icon={Truck}
            href="/pengiriman"
            value={`${formatNumber(deliveries.pending + deliveries.onTheWay)} surat jalan`}
            note={`${formatNumber(deliveries.onTheWay)} di perjalanan · ${formatNumber(deliveries.pending)} menunggu`}
            testId="stat-deliveries"
          />
        ) : null}
      </div>

      {attention.length > 0 ? (
        <section className="card" aria-label="Perlu perhatian" data-testid="attention">
          <h2 className="mb-1 text-sm font-semibold text-foreground">Perlu perhatian</h2>
          <ul className="-mx-2 flex flex-col">{attention}</ul>
        </section>
      ) : null}

      {monthly ? (
        <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
          <section className="card flex flex-col gap-3" aria-label="Penjualan 6 bulan">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground">Penjualan bersih 6 bulan</h2>
              {see("laporan") ? (
                <Link
                  href="/laporan"
                  className="text-xs font-medium text-primary-text hover:underline"
                >
                  Laporan lengkap
                </Link>
              ) : null}
            </div>
            <GroupedBarChart
              series={SALES_SERIES}
              label="Penjualan bersih per bulan, 6 bulan terakhir"
              data={monthly.map((m) => {
                const values = [Number(m.sales)];
                return {
                  key: m.key,
                  label: monthShortLabel(m),
                  title: seriesTitle(monthLabel(m), SALES_SERIES, values),
                  values,
                };
              })}
            />
          </section>
          <ListCard
            title="Produk terlaris bulan ini"
            href="/laporan"
            empty="Belum ada penjualan bulan ini."
            testId="top-products"
          >
            {topProducts.map((p) => (
              <ListRow
                key={p.id}
                href={see("produk") ? `/produk/${p.id}` : "/penjualan"}
                title={p.name}
                detail={`${formatNumber(p.quantity, { maxFractionDigits: 3 })} ${UNIT_LABELS[p.unit as ProductUnit].toLowerCase()} · ${formatNumber(p.orders)} SO`}
                aside={formatCurrency(p.amount)}
              />
            ))}
          </ListCard>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {receivables ? (
          <ListCard
            title="Invoice lewat tempo"
            count={receivables.overdueCount}
            href={see("piutang") ? "/piutang?tempo=lewat" : "/invoice"}
            empty="Tidak ada invoice lewat tempo."
            testId="overdue-invoices"
          >
            {receivables.overdueInvoices.map((i) => (
              <ListRow
                key={i.id}
                href={see("invoice") ? `/invoice/${i.id}` : "/piutang"}
                title={i.customer.name}
                detail={`${i.number} · jatuh tempo ${formatDate(i.dueDate)}`}
                aside={formatCurrency(i.rest)}
                asideNote={
                  <span className="text-danger-text">{daysLate(today, i.dueDate)} hari</span>
                }
                testId="overdue-invoice"
              />
            ))}
          </ListCard>
        ) : null}

        {seeSales ? (
          <ListCard
            title="Customer teratas bulan ini"
            href="/laporan"
            empty="Belum ada penjualan bulan ini."
          >
            {topCustomers.map((c) => (
              <ListRow
                key={c.id}
                href={see("customer") ? `/customer/${c.id}` : "/penjualan"}
                title={c.name}
                detail={`${formatNumber(c.orders)} SO`}
                aside={formatCurrency(c.amount)}
              />
            ))}
          </ListCard>
        ) : null}

        {deliveries ? (
          <ListCard
            title={isDriver ? "Pengiriman saya" : "Pengiriman berjalan"}
            count={deliveries.pending + deliveries.onTheWay}
            href="/pengiriman"
            empty="Tidak ada pengiriman yang berjalan."
            testId="open-deliveries"
          >
            {deliveries.deliveries.map((d) => (
              <ListRow
                key={d.id}
                href={`/pengiriman/${d.id}`}
                title={d.salesOrder.customer.name}
                detail={`${d.number} · ${d.driver?.fullName ?? "Belum ada driver"}${d.scheduledDate ? ` · ${formatDate(d.scheduledDate)}` : ""}`}
                aside={
                  <span className={cn("badge", DELIVERY_STATUS[d.status].badge)}>
                    {DELIVERY_STATUS[d.status].label}
                  </span>
                }
                testId="open-delivery"
              />
            ))}
          </ListCard>
        ) : null}

        {lowStock ? (
          <ListCard
            title="Stok rendah"
            count={lowStock.count}
            href="/stok?stok=rendah"
            empty="Semua produk di atas stok minimum."
            testId="low-stock"
          >
            {lowStock.products.map((p) => {
              const unit = UNIT_LABELS[p.unit as ProductUnit].toLowerCase();
              return (
                <ListRow
                  key={p.id}
                  href={see("produk") ? `/produk/${p.id}` : "/stok?stok=rendah"}
                  title={p.name}
                  detail={p.sku}
                  aside={`${formatNumber(p.quantity, { maxFractionDigits: 3 })} ${unit}`}
                  asideNote={
                    <span className="text-muted">
                      min {formatNumber(p.minStock, { maxFractionDigits: 3 })}
                    </span>
                  }
                />
              );
            })}
          </ListCard>
        ) : null}

        {purchases ? (
          <ListCard
            title="PO menunggu barang"
            count={purchases.count}
            href="/pembelian?status=ordered"
            empty="Tidak ada PO yang menunggu barang."
          >
            {purchases.orders.map((o) => {
              const late = o.expectedDate ? daysLate(today, o.expectedDate) : null;
              return (
                <ListRow
                  key={o.id}
                  href={`/pembelian/${o.id}`}
                  title={o.supplier.name}
                  detail={`${o.number} · ${PURCHASE_ORDER_STATUS[o.status].label}`}
                  aside={formatCurrency(o.total)}
                  asideNote={
                    o.expectedDate ? (
                      <span className={late && late > 0 ? "text-danger-text" : "text-muted"}>
                        {late && late > 0
                          ? `telat ${late} hari`
                          : `tiba ${formatDate(o.expectedDate)}`}
                      </span>
                    ) : (
                      <span className="text-muted">tanpa perkiraan</span>
                    )
                  }
                />
              );
            })}
          </ListCard>
        ) : null}

        {preOrders ? (
          <ListCard
            title="Preorder aktif"
            count={preOrders.count}
            href="/preorder"
            empty="Tidak ada preorder aktif."
          >
            {preOrders.orders.map((o) => {
              const late = o.eta ? daysLate(today, o.eta) : null;
              return (
                <ListRow
                  key={o.id}
                  href={`/preorder/${o.id}`}
                  title={o.customer.name}
                  detail={`${o.number} · ${PRE_ORDER_STATUS[o.status].label}`}
                  aside={formatCurrency(o.total)}
                  asideNote={
                    o.eta ? (
                      <span className={late && late > 0 ? "text-danger-text" : "text-muted"}>
                        {late && late > 0 ? `ETA lewat ${late} hari` : `ETA ${formatDate(o.eta)}`}
                      </span>
                    ) : (
                      <span className="text-muted">tanpa ETA</span>
                    )
                  }
                />
              );
            })}
          </ListCard>
        ) : null}
      </div>
    </div>
  );
}
