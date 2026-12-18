import { Plus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { SettingsNav } from "@/components/settings/settings-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSelect } from "@/components/ui/filter-select";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TableSkeleton } from "@/components/ui/skeleton";
import type { Prisma } from "@/generated/prisma/client";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { type SearchParams, enumParam, pageParam, pagination, param } from "@/lib/list-params";
import { ROLE_LABELS, ROLES } from "@/lib/permissions";
import { initials } from "@/lib/shell";
import { ROLE_BADGE, roleOptions } from "@/lib/staff-ui";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Staff" };

const STATUSES = ["aktif", "nonaktif"] as const;

export default function StaffListPage({ searchParams }: PageProps<"/pengaturan/staff">) {
  return (
    <>
      <PageHeader
        title="Staff"
        subtitle="Akun yang bisa masuk ke aplikasi dan role-nya."
        actions={
          <Link href="/pengaturan/staff/baru" className="btn btn-primary">
            <Plus aria-hidden />
            Tambah staff
          </Link>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <StaffList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function StaffList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("pengaturan", "edit");
  if (!allowed) return <AccessDenied what="pengelolaan staff" />;

  const params = await searchParams;
  const q = param(params, "q");
  const role = enumParam(params, "role", ROLES);
  const status = enumParam(params, "status", STATUSES);

  const where: Prisma.ProfileWhereInput = {
    ...(q && {
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
      ],
    }),
    ...(role && { role }),
    ...(status && { isActive: status === "aktif" }),
  };

  const total = await db.profile.count({ where });
  const page = pagination(pageParam(params), total);
  const staff = await db.profile.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    skip: page.skip,
    take: page.take,
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      createdAt: true,
    },
  });
  const filtered = Boolean(q || role || status);

  return (
    <>
      <SettingsNav active="staff" showPermissions={user.role === "owner"} />
      <>
        <div className="card p-0">
          <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row">
            {/* useSearchParams needs a Suspense boundary under cacheComponents. */}
            <Suspense>
              <SearchInput placeholder="Cari nama atau email" className="sm:max-w-xs sm:flex-1" />
              <FilterSelect
                name="role"
                label="Filter role"
                allLabel="Semua role"
                options={roleOptions(ROLES)}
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

          {staff.length === 0 ? (
            <EmptyState
              icon={Users}
              title={filtered ? "Tidak ada staff yang cocok" : "Belum ada staff"}
              description={filtered ? "Ubah kata kunci atau filter pencarian." : undefined}
              className="border-0 shadow-none"
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Telepon</th>
                    <th>Dibuat</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link
                          href={`/pengaturan/staff/${s.id}`}
                          className="group flex items-center gap-3"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-text">
                            {initials(s.fullName)}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium text-foreground group-hover:text-primary-text">
                              {s.fullName}
                              {s.id === user.id ? (
                                <span className="ml-1.5 text-xs font-normal text-muted">
                                  (Anda)
                                </span>
                              ) : null}
                            </span>
                            <span className="block truncate text-xs text-muted">{s.email}</span>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <span className={`badge ${ROLE_BADGE[s.role]}`}>{ROLE_LABELS[s.role]}</span>
                      </td>
                      <td>
                        {!s.isActive ? (
                          <span className="badge badge-danger">Nonaktif</span>
                        ) : s.mustChangePassword ? (
                          <span className="badge badge-warning">Belum ganti password</span>
                        ) : (
                          <span className="badge badge-success">Aktif</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-muted">{s.phone ?? "-"}</td>
                      <td className="whitespace-nowrap text-muted">{formatDate(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination basePath="/pengaturan/staff" params={params} {...page} />
        </div>
      </>
    </>
  );
}
