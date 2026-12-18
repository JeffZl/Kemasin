import type { Metadata } from "next";
import { Suspense } from "react";
import { DeliveryNav } from "@/components/delivery/delivery-nav";
import { VehicleManager } from "@/components/delivery/vehicle-manager";
import { AccessDenied } from "@/components/layout/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { TableSkeleton } from "@/components/ui/skeleton";
import { checkPageAccess, hasPermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { isDriver } from "@/lib/delivery-rules";

export const metadata: Metadata = { title: "Kendaraan" };

export default function VehiclesPage() {
  return (
    <>
      <PageHeader title="Pengiriman" subtitle="Kendaraan untuk mengantar barang." />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Vehicles />
      </Suspense>
    </>
  );
}

async function Vehicles() {
  const { user, allowed } = await checkPageAccess("pengiriman");
  if (!allowed || isDriver(user.role)) return <AccessDenied what="daftar kendaraan" />;
  const [vehicles, onTrip, canCreate, canEdit] = await Promise.all([
    db.vehicle.findMany({
      orderBy: [{ isActive: "desc" }, { plateNumber: "asc" }],
      select: {
        id: true,
        plateNumber: true,
        name: true,
        capacityKg: true,
        isActive: true,
        _count: { select: { deliveries: { where: { status: "delivered" } } } },
      },
    }),
    db.delivery.findMany({
      where: { status: "on_the_way", vehicleId: { not: null } },
      select: { vehicleId: true, number: true },
    }),
    hasPermission(user.role, "pengiriman", "create"),
    hasPermission(user.role, "pengiriman", "edit"),
  ]);
  const trips = new Map(onTrip.map((d) => [d.vehicleId, d.number]));

  return (
    <>
      <DeliveryNav active="kendaraan" />
      <VehicleManager
        permissions={{ canCreate, canEdit }}
        vehicles={vehicles.map((v) => ({
          id: v.id,
          plateNumber: v.plateNumber,
          name: v.name,
          capacityKg: v.capacityKg?.toString() ?? null,
          isActive: v.isActive,
          delivered: v._count.deliveries,
          onTrip: trips.get(v.id) ?? null,
        }))}
      />
    </>
  );
}
