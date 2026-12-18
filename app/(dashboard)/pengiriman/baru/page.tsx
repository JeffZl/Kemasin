import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeliveryForm } from "@/components/delivery/delivery-form";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { type SearchParams, param } from "@/lib/list-params";
import { getDeliveryFormOptions } from "@/lib/queries/deliveries";

export const metadata: Metadata = { title: "Buat surat jalan" };

export default function NewDeliveryPage({ searchParams }: PageProps<"/pengiriman/baru">) {
  return (
    <div className="max-w-3xl">
      <Link href="/pengiriman" className="btn btn-ghost btn-sm mb-3 -ml-2">
        <ArrowLeft aria-hidden />
        Pengiriman
      </Link>
      <PageHeader
        title="Buat surat jalan"
        subtitle="Stok berkurang saat barang berangkat, bukan saat surat jalan dibuat."
      />
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <NewDelivery searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewDelivery({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { allowed } = await checkPageAccess("pengiriman", "create");
  if (!allowed) return <AccessDenied what="pembuatan surat jalan" />;
  const [options, params] = await Promise.all([getDeliveryFormOptions(), searchParams]);
  const order = options.orders.find((o) => o.id === param(params, "so"));
  const today = jakartaToday();

  return (
    <DeliveryForm
      orders={options.orders}
      drivers={options.drivers}
      vehicles={options.vehicles}
      cancelHref={order ? `/penjualan/${order.id}` : "/pengiriman"}
      initial={{
        salesOrderId: order?.id ?? "",
        driverId: options.drivers.length === 1 ? options.drivers[0].id : "",
        vehicleId: options.vehicles.length === 1 ? options.vehicles[0].id : "",
        scheduledDate: order && order.orderDate > today ? order.orderDate : today,
        eta: "",
        address: order?.address ?? "",
        notes: "",
      }}
    />
  );
}
