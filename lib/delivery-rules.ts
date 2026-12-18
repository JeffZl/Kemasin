import type { DeliveryStatus, Role, SalesOrderStatus } from "@/generated/prisma/enums";

export type DeliveryStep = "depart" | "deliver" | "fail" | "cancel";

const FROM: Record<DeliveryStep, readonly DeliveryStatus[]> = {
  depart: ["pending"],
  deliver: ["on_the_way"],
  fail: ["on_the_way"],
  cancel: ["pending"],
};

export const STEP_TARGET: Record<DeliveryStep, DeliveryStatus> = {
  depart: "on_the_way",
  deliver: "delivered",
  fail: "failed",
  cancel: "cancelled",
};

export function canStep(status: DeliveryStatus, step: DeliveryStep): boolean {
  return FROM[step].includes(status);
}

export const isEditable = (status: DeliveryStatus) => status === "pending";

/** Notes that still carry the goods, or did. A failed or cancelled note can be replaced. */
export const ACTIVE_DELIVERY_STATUSES = [
  "pending",
  "on_the_way",
  "delivered",
] as const satisfies readonly DeliveryStatus[];

/** Notes the order is waiting on; while one exists the SO moves only through it. */
export const OPEN_DELIVERY_STATUSES = [
  "pending",
  "on_the_way",
] as const satisfies readonly DeliveryStatus[];

/** Goods can be sent for an order that is confirmed, or already out after a failed trip. */
export function canDeliverOrder(status: SalesOrderStatus): boolean {
  return status === "confirmed" || status === "shipping";
}

/** Drivers see only their own notes and may only move them along the road. */
export const isDriver = (role: Role) => role === "driver";

export function driverMayAct(
  user: { id: string; role: Role },
  delivery: { driverId: string | null },
  step: DeliveryStep,
): boolean {
  if (!isDriver(user.role)) return true;
  return delivery.driverId === user.id && step !== "cancel";
}

/** What the order needs when the note moves: depart ships it, delivered completes it. */
export function orderStepFor(
  step: "depart" | "deliver",
  orderStatus: SalesOrderStatus,
): "ship" | "complete" | "none" | "invalid" {
  if (step === "depart") {
    if (orderStatus === "confirmed") return "ship";
    return orderStatus === "shipping" ? "none" : "invalid";
  }
  if (orderStatus === "shipping") return "complete";
  return orderStatus === "completed" ? "none" : "invalid";
}
