import { Plus, Users, Tags } from "lucide-react";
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
import { TabLinks } from "@/components/ui/tab-links";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { segmentBadge } from "@/lib/customer";
import { db } from "@/lib/db";
import { customerFilter } from "@/lib/list-filters";
import { type SearchParams, pageParam, pagination, param, withParams } from "@/lib/list-params";
import { getOutstanding, getSalesOptions, getSegmentOptions } from "@/lib/queries/customers";
import { cn, formatCurrency } from "@/lib/utils";

export const metadata: Metadata = { title: "Customer" };

export default function CustomersPage({ searchParams }: PageProps<"/customer">) {
  return (
    <>
      <PageHeader
        title="Customer"
        subtitle="Toko dan perusahaan pelanggan, limit kredit, dan piutangnya."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <CustomerList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("customer");
  if (!allowed) return null;
  const [canCreate, canEdit] = await Promise.all([
    hasPermission(user.role, "customer", "create"),
    hasPermission(user.role, "customer", "edit"),
  ]);
  return (
    <>
      <Link href="/customer/segmen" className="btn btn-secondary">
        <Tags aria-hidden />
        {canEdit ? "Kelola segmen" : "Segmen"}
      </Link>
      {canCreate ? (
        <Link href="/customer/baru" className="btn btn-primary">
          <Plus aria-hidden />
          Tambah customer
        </Link>
      ) : null}
    </>
  );
}

async function CustomerList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("customer");
  if (!allowed) return <AccessDenied what="modul Customer" />;

  const params = await searchParams;
  const canExport = await hasPermission(user.role, "customer", "export");
  const { where, filtered } = customerFilter(params);
  const segment = param(params, "segmen");

  const [total, salesOptions, segments, canSeeReceivables] = await Promise.all([
    db.customer.count({ where }),
    getSalesOptions(),
    getSegmentOptions(),
    hasPermission(user.role, "piutang", "view"),
  ]);
  const page = pagination(pageParam(params), total);
  const customers = await db.customer.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      code: true,
      name: true,
      segment: { select: { name: true, color: true } },
      city: true,
      creditLimit: true,
      isActive: true,
      sales: { select: { fullName: true } },
    },
  });
  const outstanding = canSeeReceivables
    ? await getOutstanding(customers.map((c) => c.id))
    : new Map();

  return (
    <>
      <TabLinks
        label="Segmen customer"
        active={segments.some((s) => s.id === segment) ? segment! : "semua"}
        tabs={[
          {
            value: "semua",
            label: "Semua",
            href: `/customer${withParams(params, { segmen: undefined, page: undefined })}`,
          },
          ...segments.map((s) => ({
            value: s.id,
            label: s.name,
            href: `/customer${withParams(params, { segmen: s.id, page: undefined })}`,
          })),
        ]}
      />
      <div className="card p-0">
        <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row">
          <Suspense>
            <SearchInput
              placeholder="Cari nama, kode, kontak, kota"
              className="sm:max-w-xs sm:flex-1"
            />
            <FilterSelect
              name="sales"
              label="Filter sales"
              allLabel="Semua sales"
              options={[
                ...salesOptions.map((s) => ({ value: s.id, label: s.fullName })),
                { value: "tanpa", label: "Tanpa sales" },
              ]}
            />
            <FilterSelect
              name="status"
              label="Filter status"
              allLabel="Semua status"
              options={[
                { value: "aktif", label: "Aktif" },
                { value: "nonaktif", label: "Nonaktif" },
              ]}
            />
          </Suspense>
          {canExport ? (
            <div className="sm:ml-auto">
              <ExportButton modul="customer" params={params} />
            </div>
          ) : null}
        </div>

        {customers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={filtered ? "Tidak ada customer yang cocok" : "Belum ada customer"}
            description={filtered ? "Ubah kata kunci, segmen, atau filter." : undefined}
            className="border-0 shadow-none"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Segmen</th>
                  <th>Kota</th>
                  <th>Sales</th>
                  <th className="text-right">Limit kredit</th>
                  {canSeeReceivables ? <th className="text-right">Piutang</th> : null}
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const owed = outstanding.get(c.id);
                  const overLimit = owed && Number(c.creditLimit) > 0 && owed.gt(c.creditLimit);
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/customer/${c.id}`} className="group block">
                          <span className="block font-medium text-foreground group-hover:text-primary-text">
                            {c.name}
                          </span>
                          <span className="block font-mono text-xs text-muted">{c.code}</span>
                        </Link>
                      </td>
                      <td>
                        <span className={cn("badge", segmentBadge(c.segment.color))}>
                          {c.segment.name}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-muted">{c.city ?? "-"}</td>
                      <td className="whitespace-nowrap text-muted">{c.sales?.fullName ?? "-"}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {Number(c.creditLimit) > 0 ? formatCurrency(c.creditLimit) : "Tunai"}
                      </td>
                      {canSeeReceivables ? (
                        <td
                          className={cn(
                            "text-right whitespace-nowrap tabular-nums",
                            overLimit && "font-medium text-danger-text",
                          )}
                        >
                          {owed && !owed.isZero() ? formatCurrency(owed) : "-"}
                        </td>
                      ) : null}
                      <td>
                        {c.isActive ? (
                          <span className="badge badge-success">Aktif</span>
                        ) : (
                          <span className="badge badge-secondary">Nonaktif</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination basePath="/customer" params={params} {...page} />
      </div>
    </>
  );
}
