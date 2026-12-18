import { Plus, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeliveryNav } from "@/components/delivery/delivery-nav";
import { AccessDenied } from "@/components/layout/access-denied";
import { DateFilter } from "@/components/ui/date-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { toDateColumn } from "@/lib/dates";
import { isDriver } from "@/lib/delivery-rules";
import { DELIVERY_STATUS } from "@/lib/delivery-status";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { getDrivers } from "@/lib/queries/deliveries";
import { cn, formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Pengiriman" };

const STATUSES = ["pending", "on_the_way", "delivered", "failed", "cancelled"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function DeliveriesPage({ searchParams }: PageProps<"/pengiriman">) {
  return (
    <>
      <PageHeader
        title="Pengiriman"
        subtitle="Surat jalan, driver, dan kendaraan."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <DeliveryList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("pengiriman");
  if (!allowed || !(await hasPermission(user.role, "pengiriman", "create"))) return null;
  return (
    <Link href="/pengiriman/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Buat surat jalan
    </Link>
  );
}

async function DeliveryList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("pengiriman");
  if (!allowed) return <AccessDenied what="modul Pengiriman" />;
  const driver = isDriver(user.role);

  const params = await searchParams;
  const q = param(params, "q");
  const status = enumParam(params, "status", STATUSES);
  const driverParam = param(params, "driver");
  const driverId = !driver && driverParam && UUID_RE.test(driverParam) ? driverParam : undefined;
  const from = param(params, "dari");
  const to = param(params, "sampai");

  const where: Prisma.DeliveryWhereInput = {
    // Drivers only ever see the notes assigned to them.
    ...(driver ? { driverId: user.id } : driverId && { driverId }),
    ...(q && {
      OR: [
        { number: { contains: q, mode: "insensitive" } },
        { salesOrder: { number: { contains: q, mode: "insensitive" } } },
        { salesOrder: { customer: { name: { contains: q, mode: "insensitive" } } } },
      ],
    }),
    ...(status && { status }),
    ...((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))
      ? {
          scheduledDate: {
            ...(from && DATE_RE.test(from) && { gte: toDateColumn(from) }),
            ...(to && DATE_RE.test(to) && { lte: toDateColumn(to) }),
          },
        }
      : {}),
  };

  const [total, drivers] = await Promise.all([
    db.delivery.count({ where }),
    driver ? [] : getDrivers(),
  ]);
  const page = pagination(pageParam(params), total);
  const deliveries = await db.delivery.findMany({
    where,
    orderBy: [{ scheduledDate: "desc" }, { number: "desc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      number: true,
      status: true,
      scheduledDate: true,
      eta: true,
      salesOrder: { select: { number: true, customer: { select: { name: true } } } },
      driver: { select: { fullName: true } },
      vehicle: { select: { plateNumber: true } },
    },
  });
  const filtered = Boolean(q || status || driverId || from || to);

  return (
    <>
      {driver ? null : <DeliveryNav active="surat-jalan" />}
      <div className="card p-0">
        <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <Suspense>
            <SearchInput
              placeholder="Cari no. surat jalan, SO, atau customer"
              className="sm:max-w-xs sm:flex-1"
            />
            <FilterSelect
              name="status"
              label="Filter status"
              allLabel="Semua status"
              options={STATUSES.map((s) => ({ value: s, label: DELIVERY_STATUS[s].label }))}
            />
            {driver ? null : (
              <FilterSelect
                name="driver"
                label="Filter driver"
                allLabel="Semua driver"
                options={drivers.map((d) => ({ value: d.id, label: d.fullName }))}
              />
            )}
            <DateFilter name="dari" label="Dari" />
            <DateFilter name="sampai" label="Sampai" />
          </Suspense>
        </div>
        {deliveries.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={
              filtered
                ? "Tidak ada surat jalan yang cocok"
                : driver
                  ? "Belum ada pengiriman untuk Anda"
                  : "Belum ada surat jalan"
            }
            description={filtered ? "Ubah kata kunci atau filter." : undefined}
            className="border-0 shadow-none"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. surat jalan</th>
                  <th>Tanggal kirim</th>
                  <th>SO</th>
                  <th>Customer</th>
                  {driver ? null : <th>Driver</th>}
                  <th>Kendaraan</th>
                  <th>Perkiraan tiba</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.map((d) => (
                  <tr key={d.id} data-testid="delivery-row">
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/pengiriman/${d.id}`}
                        className="font-mono text-xs font-medium text-primary-text hover:underline"
                      >
                        {d.number}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{formatDate(d.scheduledDate)}</td>
                    <td className="font-mono text-xs whitespace-nowrap">{d.salesOrder.number}</td>
                    <td>{d.salesOrder.customer.name}</td>
                    {driver ? null : (
                      <td className={d.driver ? undefined : "text-muted"}>
                        {d.driver?.fullName ?? "Belum ditentukan"}
                      </td>
                    )}
                    <td className="font-mono text-xs whitespace-nowrap">
                      {d.vehicle?.plateNumber ?? "-"}
                    </td>
                    <td className="whitespace-nowrap text-muted">
                      {formatDate(d.eta, "datetime")}
                    </td>
                    <td>
                      <span className={cn("badge", DELIVERY_STATUS[d.status].badge)}>
                        {DELIVERY_STATUS[d.status].label}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination basePath="/pengiriman" params={params} {...page} />
      </div>
    </>
  );
}
