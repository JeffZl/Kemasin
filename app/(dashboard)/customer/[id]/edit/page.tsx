import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { AccessDenied } from "@/components/layout/access-denied";
import { CustomerForm } from "@/components/customers/customer-form";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSalesOptions, getSegmentOptions } from "@/lib/queries/customers";

export const metadata: Metadata = { title: "Ubah customer" };

export default function EditCustomerPage({ params }: PageProps<"/customer/[id]/edit">) {
  return (
    <div className="max-w-3xl">
      <Suspense fallback={<CardSkeleton lines={10} />}>
        <EditCustomer params={params} />
      </Suspense>
    </div>
  );
}

async function EditCustomer({ params }: { params: Promise<{ id: string }> }) {
  const { allowed } = await checkPageAccess("customer", "edit");
  if (!allowed) return <AccessDenied what="pengubahan customer" />;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const customer = await db.customer.findUnique({ where: { id } });
  if (!customer) notFound();
  const [salesOptions, segments] = await Promise.all([
    getSalesOptions(customer.salesId),
    getSegmentOptions(customer.segmentId),
  ]);

  return (
    <>
      <Link href={`/customer/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        {customer.name}
      </Link>
      <PageHeader title="Ubah customer" subtitle={customer.code} />
      <div className="card">
        <CustomerForm
          salesOptions={salesOptions}
          segments={segments}
          customerId={id}
          cancelHref={`/customer/${id}`}
          initial={{
            name: customer.name,
            segmentId: customer.segmentId,
            contactName: customer.contactName ?? "",
            phone: customer.phone ?? "",
            email: customer.email ?? "",
            address: customer.address ?? "",
            city: customer.city ?? "",
            npwp: customer.npwp ?? "",
            creditLimit: customer.creditLimit.toString(),
            paymentTermDays: String(customer.paymentTermDays),
            salesId: customer.salesId ?? "",
            notes: customer.notes ?? "",
          }}
        />
      </div>
    </>
  );
}
