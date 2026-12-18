import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { DeliveryForm } from "@/components/delivery/delivery-form";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { fromDateColumn, toJakartaDateTimeInput } from "@/lib/dates";
import { isDriver, isEditable } from "@/lib/delivery-rules";
import { getDrivers } from "@/lib/queries/deliveries";

export const metadata: Metadata = { title: "Ubah surat jalan" };

export default function EditDeliveryPage({ params }: PageProps<"/pengiriman/[id]/edit">) {
  return (
    <div className="max-w-3xl">
      <Suspense fallback={<CardSkeleton lines={8} />}>
        <EditDelivery params={params} />
      </Suspense>
    </div>
  );
}

async function EditDelivery({ params }: { params: Promise<{ id: string }> }) {
  const { user, allowed } = await checkPageAccess("pengiriman", "edit");
  if (!allowed || isDriver(user.role)) return <AccessDenied what="perubahan surat jalan" />;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [delivery, drivers, vehicles] = await Promise.all([
    db.delivery.findUnique({
      where: { id },
      select: {
        number: true,
        status: true,
        salesOrderId: true,
        driverId: true,
        vehicleId: true,
        scheduledDate: true,
        eta: true,
        address: true,
        notes: true,
        salesOrder: {
          select: {
            number: true,
            orderDate: true,
            status: true,
            customer: { select: { name: true } },
          },
        },
      },
    }),
    getDrivers(),
    db.vehicle.findMany({
      where: { isActive: true },
      orderBy: { plateNumber: "asc" },
      select: { id: true, plateNumber: true, name: true },
    }),
  ]);
  if (!delivery) notFound();
  const back = (
    <Link href={`/pengiriman/${id}`} className="btn btn-ghost btn-sm mb-3 -ml-2">
      <ArrowLeft aria-hidden />
      {delivery.number}
    </Link>
  );
  if (!isEditable(delivery.status)) {
    return (
      <>
        {back}
        <PageHeader title={`Ubah ${delivery.number}`} />
        <p className="card text-sm text-muted">
          Surat jalan yang sudah berangkat tidak bisa diubah.
        </p>
      </>
    );
  }

  return (
    <>
      {back}
      <PageHeader title={`Ubah ${delivery.number}`} />
      <DeliveryForm
        deliveryId={id}
        drivers={drivers}
        vehicles={vehicles}
        cancelHref={`/pengiriman/${id}`}
        orders={[
          {
            id: delivery.salesOrderId,
            number: delivery.salesOrder.number,
            orderDate: fromDateColumn(delivery.salesOrder.orderDate),
            shipped: delivery.salesOrder.status === "shipping",
            customer: delivery.salesOrder.customer.name,
            address: delivery.address ?? "",
          },
        ]}
        initial={{
          salesOrderId: delivery.salesOrderId,
          driverId: delivery.driverId ?? "",
          vehicleId: delivery.vehicleId ?? "",
          scheduledDate: delivery.scheduledDate ? fromDateColumn(delivery.scheduledDate) : "",
          eta: delivery.eta ? toJakartaDateTimeInput(delivery.eta) : "",
          address: delivery.address ?? "",
          notes: delivery.notes ?? "",
        }}
      />
    </>
  );
}
