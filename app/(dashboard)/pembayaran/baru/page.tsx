import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { PaymentForm } from "@/components/payments/payment-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { getPaymentFormOptions } from "@/lib/queries/payments";

export const metadata: Metadata = { title: "Catat pembayaran" };

export default function NewPaymentPage({ searchParams }: PageProps<"/pembayaran/baru">) {
  return (
    <div className="max-w-5xl">
      <Link href="/pembayaran" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pembayaran
      </Link>
      <PageHeader
        title="Catat pembayaran"
        subtitle="Pembayaran dibagi ke invoice terbuka milik customer."
      />
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <NewPayment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewPayment({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("pembayaran", "create");
  if (!allowed) return <AccessDenied what="pencatatan pembayaran" />;
  const [options, params] = await Promise.all([getPaymentFormOptions(), searchParams]);
  if (options.customers.length === 0) {
    return <p className="card text-sm text-muted">Tidak ada invoice yang belum dibayar.</p>;
  }
  const customerId = param(params, "customer") ?? "";
  const invoiceId = param(params, "invoice") ?? "";

  return (
    <PaymentForm
      customers={options.customers}
      invoices={options.invoices}
      today={jakartaToday()}
      initial={{
        customerId: options.customers.some((c) => c.id === customerId) ? customerId : "",
        invoiceId,
      }}
    />
  );
}
