import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AccessDenied } from "@/components/layout/access-denied";
import { CustomerForm, EMPTY_CUSTOMER } from "@/components/customers/customer-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { getSalesOptions, getSegmentOptions } from "@/lib/queries/customers";
import { getGeneralSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Tambah customer" };

export default function NewCustomerPage() {
  return (
    <div className="max-w-3xl">
      <Link href="/customer" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Customer
      </Link>
      <PageHeader title="Tambah customer" subtitle="Kode customer dibuat otomatis." />
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <NewCustomerForm />
      </Suspense>
    </div>
  );
}

async function NewCustomerForm() {
  const { user, allowed } = await checkPageAccess("customer", "create");
  if (!allowed) return <AccessDenied what="penambahan customer" />;
  const [salesOptions, segments, general] = await Promise.all([
    getSalesOptions(),
    getSegmentOptions(),
    getGeneralSettings(),
  ]);
  return (
    <div className="card">
      <CustomerForm
        salesOptions={salesOptions}
        segments={segments}
        cancelHref="/customer"
        // A sales creating a customer is its sales by default.
        initial={{
          ...EMPTY_CUSTOMER,
          salesId: user.role === "sales" ? user.id : "",
          paymentTermDays: String(general.defaultPaymentTermDays),
        }}
      />
    </div>
  );
}
