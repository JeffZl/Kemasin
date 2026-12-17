import { Factory, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { OPEN_PO_STATUSES } from "@/lib/purchase-status";
import { formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Supplier" };

const STATUSES = ["aktif", "nonaktif"] as const;

export default function SuppliersPage({ searchParams }: PageProps<"/supplier">) {
  return (
    <>
      <PageHeader
        title="Supplier"
        subtitle="Pabrik dan pemasok, kontak, dan termin pembayarannya."
        actions={
          <Suspense>
            <HeaderActions />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <SupplierList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HeaderActions() {
  const { user, allowed } = await checkPageAccess("supplier");
  if (!allowed || !(await hasPermission(user.role, "supplier", "create"))) return null;
  return (
    <Link href="/supplier/baru" className="btn btn-primary">
      <Plus aria-hidden />
      Tambah supplier
    </Link>
  );
}

async function SupplierList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("supplier");
  if (!allowed) return <AccessDenied what="modul Supplier" />;

  const params = await searchParams;
  const q = param(params, "q");
  const status = enumParam(params, "status", STATUSES);
  const where: Prisma.SupplierWhereInput = {
    ...(q && {
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { code: { contains: q, mode: "insensitive" } },
        { contactName: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ],
    }),
    ...(status && { isActive: status === "aktif" }),
  };

  const [total, canSeePurchases] = await Promise.all([
    db.supplier.count({ where }),
    hasPermission(user.role, "pembelian", "view"),
  ]);
  const page = pagination(pageParam(params), total);
  const suppliers = await db.supplier.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      code: true,
      name: true,
      contactName: true,
      phone: true,
      city: true,
      paymentTermDays: true,
      isActive: true,
    },
  });
  const openPos = canSeePurchases
    ? new Map(
        (
          await db.purchaseOrder.groupBy({
            by: ["supplierId"],
            where: {
              supplierId: { in: suppliers.map((s) => s.id) },
              status: { in: [...OPEN_PO_STATUSES] },
            },
            _count: { _all: true },
          })
        ).map((r) => [r.supplierId, r._count._all]),
      )
    : new Map<string, number>();
  const filtered = Boolean(q || status);

  return (
    <div className="card p-0">
      <div className="flex flex-col flex-wrap gap-3 border-b border-border p-4 sm:flex-row">
        <Suspense>
          <SearchInput
            placeholder="Cari nama, kode, kontak, kota"
            className="sm:max-w-xs sm:flex-1"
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
      </div>

      {suppliers.length === 0 ? (
        <EmptyState
          icon={Factory}
          title={filtered ? "Tidak ada supplier yang cocok" : "Belum ada supplier"}
          description={filtered ? "Ubah kata kunci atau filter pencarian." : undefined}
          className="border-0 shadow-none"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Kota</th>
                <th>Kontak</th>
                <th className="text-right">Termin</th>
                {canSeePurchases ? <th className="text-right">PO berjalan</th> : null}
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/supplier/${s.id}`} className="group block">
                      <span className="block font-medium text-foreground group-hover:text-primary-text">
                        {s.name}
                      </span>
                      <span className="block font-mono text-xs text-muted">{s.code}</span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap text-muted">{s.city ?? "-"}</td>
                  <td className="text-muted">
                    {s.contactName ?? "-"}
                    {s.phone ? <span className="block text-xs">{s.phone}</span> : null}
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {s.paymentTermDays > 0 ? `${s.paymentTermDays} hari` : "Tunai"}
                  </td>
                  {canSeePurchases ? (
                    <td className="text-right tabular-nums">
                      {formatNumber(openPos.get(s.id) ?? 0)}
                    </td>
                  ) : null}
                  <td>
                    {s.isActive ? (
                      <span className="badge badge-success">Aktif</span>
                    ) : (
                      <span className="badge badge-secondary">Nonaktif</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination basePath="/supplier" params={params} {...page} />
    </div>
  );
}
