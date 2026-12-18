import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { MonthNav } from "@/components/sales-team/month-nav";
import { TargetForm } from "@/components/sales-team/target-form";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import {
  monthFromIsoDate,
  monthLabel,
  monthParam,
  parseMonth,
  shiftMonth,
} from "@/lib/sales-team-rules";

export const metadata: Metadata = { title: "Atur target" };

export default function TargetsPage({ searchParams }: PageProps<"/sales-team/target">) {
  return (
    <div className="max-w-4xl">
      <Link href="/sales-team" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Sales Team
      </Link>
      <PageHeader
        title="Atur target"
        subtitle="Target penjualan bersih per sales untuk satu bulan."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Targets searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Targets({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("sales_team", "edit");
  if (!allowed) return <AccessDenied what="pengaturan target" />;
  const month = parseMonth(param(await searchParams, "bulan"), monthFromIsoDate(jakartaToday()));
  const previous = shiftMonth(month, -1);
  const targets = await db.salesTarget.findMany({
    where: { OR: [month, previous] },
    select: { salesId: true, year: true, month: true, targetAmount: true },
  });
  const people = await db.profile.findMany({
    where: {
      role: "sales",
      OR: [{ isActive: true }, { id: { in: targets.map((t) => t.salesId) } }],
    },
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    select: { id: true, fullName: true, isActive: true },
  });
  const amount = (salesId: string, m: typeof month) =>
    targets
      .find((t) => t.salesId === salesId && t.year === m.year && t.month === m.month)
      ?.targetAmount.toFixed(0) ?? "";

  return (
    <div className="flex flex-col gap-4">
      <MonthNav basePath="/sales-team/target" month={month} />
      <TargetForm
        key={monthParam(month)}
        month={monthParam(month)}
        monthLabel={monthLabel(month)}
        backHref={`/sales-team?bulan=${monthParam(month)}`}
        people={people.map((p) => ({
          ...p,
          target: amount(p.id, month),
          previous: amount(p.id, previous),
        }))}
      />
    </div>
  );
}
