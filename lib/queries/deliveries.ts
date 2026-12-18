import "server-only";
import { db } from "@/lib/db";
import { ACTIVE_DELIVERY_STATUSES } from "@/lib/delivery-rules";

/** Orders waiting for a note (confirmed, or out after a failed trip), drivers and vehicles. */
export async function getDeliveryFormOptions() {
  const [orders, drivers, vehicles] = await Promise.all([
    db.salesOrder.findMany({
      where: {
        status: { in: ["confirmed", "shipping"] },
        deliveries: { none: { status: { in: [...ACTIVE_DELIVERY_STATUSES] } } },
      },
      orderBy: [{ orderDate: "asc" }, { number: "asc" }],
      select: {
        id: true,
        number: true,
        orderDate: true,
        status: true,
        customer: { select: { name: true, address: true, city: true } },
      },
    }),
    getDrivers(),
    db.vehicle.findMany({
      where: { isActive: true },
      orderBy: { plateNumber: "asc" },
      select: { id: true, plateNumber: true, name: true },
    }),
  ]);
  return {
    orders: orders.map((o) => ({
      id: o.id,
      number: o.number,
      orderDate: o.orderDate.toISOString().slice(0, 10),
      shipped: o.status === "shipping",
      customer: o.customer.name,
      address: [o.customer.address, o.customer.city].filter(Boolean).join(", "),
    })),
    drivers,
    vehicles,
  };
}

export function getDrivers() {
  return db.profile.findMany({
    where: { role: "driver", isActive: true },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true },
  });
}
