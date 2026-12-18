import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { ReturnForm } from "@/components/returns/return-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { TabLinks } from "@/components/ui/tab-links";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { getReturnLines, getReturnSources } from "@/lib/queries/returns";

export const metadata: Metadata = { title: "Buat retur" };

export default function NewReturnPage({ searchParams }: PageProps<"/retur/baru">) {
  return (
    <div className="max-w-5xl">
      <Link href="/retur" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Retur
      </Link>
      <PageHeader
        title="Buat retur"
        subtitle="Retur disimpan dulu, lalu diproses untuk mengubah stok dan invoice."
      />
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <NewReturn searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewReturn({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { user, allowed } = await checkPageAccess("retur", "create");
  if (!allowed) return <AccessDenied what="pembuatan retur" />;
  const params = await searchParams;
  const canSupplier = await hasPermission(user.role, "pembelian", "view");
  const type = param(params, "jenis") === "supplier" && canSupplier ? "supplier" : "customer";
  const sourceKey = type === "customer" ? "so" : "po";
  const sourceParam = param(params, sourceKey);
  const sourceId = sourceParam && z.uuid().safeParse(sourceParam).success ? sourceParam : null;

  const [sources, detail] = await Promise.all([
    getReturnSources(type),
    sourceId ? getReturnLines(type, sourceId) : null,
  ]);
  const label = type === "customer" ? "Sales order (selesai)" : "Purchase order";

  return (
    <>
      {canSupplier ? (
        <TabLinks
          label="Jenis retur"
          active={type}
          tabs={[
            { value: "customer", label: "Retur customer", href: "/retur/baru?jenis=customer" },
            { value: "supplier", label: "Retur ke supplier", href: "/retur/baru?jenis=supplier" },
          ]}
        />
      ) : null}
      <form method="get" className="card mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <input type="hidden" name="jenis" value={type} />
        <div className="flex-1">
          <label htmlFor="source" className="form-label">
            {label}
          </label>
          <select id="source" name={sourceKey} defaultValue={sourceId ?? ""} className="form-input">
            <option value="">Pilih dokumen asal</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-secondary">
          Tampilkan barang
        </button>
      </form>

      {sourceId && !detail ? (
        <p className="card text-sm text-muted">Dokumen ini tidak bisa diretur.</p>
      ) : null}
      {detail ? (
        <>
          <p className="mb-4 text-sm text-muted">
            <span className="font-mono text-foreground">{detail.number}</span> · {detail.party} ·
            gudang {detail.warehouse}
          </p>
          <ReturnForm
            key={sourceId}
            type={type}
            sourceId={sourceId!}
            lines={detail.lines}
            today={jakartaToday()}
            cancelHref="/retur"
          />
        </>
      ) : null}
    </>
  );
}
