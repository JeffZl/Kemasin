import "server-only";
import type { DeliveryStatus, Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/action-state";
import type { CurrentUser } from "@/lib/auth";
import { fromJakartaDateTimeInput, toDateColumn } from "@/lib/dates";
import {
  ACTIVE_DELIVERY_STATUSES,
  type DeliveryStep,
  OPEN_DELIVERY_STATUSES,
  STEP_TARGET,
  canDeliverOrder,
  canStep,
  driverMayAct,
  isEditable,
  orderStepFor,
} from "@/lib/delivery-rules";
import { nextDocumentNumber } from "@/lib/document-number";
import { notifyDeliveryAssigned, notifyDeliveryOutcome } from "@/lib/notifications";
import { completeSalesOrder, lockSalesOrder, shipSalesOrder } from "@/lib/sales-orders";
import type { DeliveryFields, DeliveryInput, DeliveryStepInput } from "@/lib/validators/delivery";

type Tx = Prisma.TransactionClient;

const STEP_ERRORS: Record<DeliveryStep, string> = {
  depart: "Hanya surat jalan yang menunggu berangkat yang bisa diberangkatkan.",
  deliver: "Hanya surat jalan dalam perjalanan yang bisa ditandai terkirim.",
  fail: "Hanya surat jalan dalam perjalanan yang bisa ditandai gagal.",
  cancel: "Surat jalan yang sudah berangkat tidak bisa dibatalkan.",
};

type LockedDelivery = {
  status: DeliveryStatus;
  salesOrderId: string;
  driverId: string | null;
  vehicleId: string | null;
  notes: string | null;
};

/** Locks the note for the rest of the transaction. */
async function lockDelivery(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<LockedDelivery[]>`
    SELECT "status", "salesOrderId", "driverId", "vehicleId", "notes"
    FROM "deliveries" WHERE "id" = ${id}::uuid FOR UPDATE`;
  if (!row) throw new ActionError("Surat jalan tidak ditemukan.");
  return row;
}

/** Only active drivers and active vehicles can be put on a note. */
async function checkAssignees(tx: Tx, driverId: string | null, vehicleId: string | null) {
  const [driver, vehicle] = await Promise.all([
    driverId
      ? tx.profile.findUnique({ where: { id: driverId }, select: { role: true, isActive: true } })
      : null,
    vehicleId
      ? tx.vehicle.findUnique({ where: { id: vehicleId }, select: { isActive: true } })
      : null,
  ]);
  if (driverId && (driver?.role !== "driver" || !driver.isActive)) {
    throw new ActionError("Driver tidak ditemukan atau tidak aktif. Pilih driver lain.");
  }
  if (vehicleId && !vehicle?.isActive) {
    throw new ActionError("Kendaraan tidak aktif. Pilih kendaraan lain.");
  }
}

function headerData(input: DeliveryFields) {
  return {
    driverId: input.driverId,
    vehicleId: input.vehicleId,
    scheduledDate: toDateColumn(input.scheduledDate),
    eta: input.eta ? fromJakartaDateTimeInput(input.eta) : null,
    address: input.address,
    notes: input.notes,
  };
}

async function checkScheduledDate(tx: Tx, salesOrderId: string, scheduledDate: string) {
  const order = await tx.salesOrder.findUniqueOrThrow({
    where: { id: salesOrderId },
    select: { orderDate: true },
  });
  if (toDateColumn(scheduledDate) < order.orderDate) {
    throw new ActionError("Tanggal kirim tidak boleh sebelum tanggal SO.");
  }
}

/**
 * One note per trip. The order row is locked first, so two notes for the same order
 * can't be created at once; a failed or cancelled note may be replaced.
 */
export async function createDelivery(tx: Tx, input: DeliveryInput, user: CurrentUser) {
  const status = await lockSalesOrder(tx, input.salesOrderId);
  if (!canDeliverOrder(status)) {
    throw new ActionError(
      "Surat jalan hanya untuk SO yang sudah dikonfirmasi atau sedang dikirim.",
    );
  }
  const existing = await tx.delivery.findFirst({
    where: { salesOrderId: input.salesOrderId, status: { in: [...ACTIVE_DELIVERY_STATUSES] } },
    select: { number: true },
  });
  if (existing) throw new ActionError(`SO ini sudah punya surat jalan ${existing.number}.`);
  await checkScheduledDate(tx, input.salesOrderId, input.scheduledDate);
  await checkAssignees(tx, input.driverId, input.vehicleId);

  const data = headerData(input);
  const created = await tx.delivery.create({
    data: {
      ...data,
      number: await nextDocumentNumber(tx, "delivery", data.scheduledDate),
      salesOrderId: input.salesOrderId,
      createdById: user.id,
    },
    select: { id: true },
  });
  if (input.driverId) await notifyDeliveryAssigned(tx, created.id, user.id);
  return created;
}

export async function updateDelivery(tx: Tx, id: string, input: DeliveryFields, user: CurrentUser) {
  const delivery = await lockDelivery(tx, id);
  if (!isEditable(delivery.status)) {
    throw new ActionError("Surat jalan yang sudah berangkat tidak bisa diubah.");
  }
  await checkScheduledDate(tx, delivery.salesOrderId, input.scheduledDate);
  await checkAssignees(tx, input.driverId, input.vehicleId);
  await tx.delivery.update({ where: { id }, data: headerData(input) });
  // Tell a newly assigned driver; a driver who keeps the trip already knows.
  if (input.driverId && input.driverId !== delivery.driverId) {
    await notifyDeliveryAssigned(tx, id, user.id);
  }
}

const ORDER_INVALID: Record<"depart" | "deliver", string> = {
  depart: "SO tidak bisa dikirim lagi (sudah selesai atau dibatalkan).",
  deliver: "SO belum dikirim atau sudah dibatalkan.",
};

/**
 * Moves the note one step. Departure ships the order (stock out) and delivery completes
 * it (invoice), each only once: an order already shipped or completed is left as is.
 */
export async function stepDelivery(tx: Tx, input: DeliveryStepInput, user: CurrentUser) {
  const { id, step } = input;
  const delivery = await lockDelivery(tx, id);
  if (!driverMayAct(user, delivery, step)) {
    throw new ActionError("Surat jalan ini bukan tugas Anda.");
  }
  if (!canStep(delivery.status, step)) throw new ActionError(STEP_ERRORS[step]);

  if (step === "depart" || step === "deliver") {
    const orderStatus = await lockSalesOrder(tx, delivery.salesOrderId);
    const orderStep = orderStepFor(step, orderStatus);
    if (orderStep === "invalid") throw new ActionError(ORDER_INVALID[step]);
    if (step === "depart") {
      if (!delivery.driverId || !delivery.vehicleId) {
        throw new ActionError("Pilih driver dan kendaraan sebelum berangkat.");
      }
      await checkAssignees(tx, delivery.driverId, delivery.vehicleId);
      if (orderStep === "ship") await shipSalesOrder(tx, delivery.salesOrderId, user);
    } else if (orderStep === "complete") {
      await completeSalesOrder(tx, delivery.salesOrderId, user);
    }
  }

  const now = new Date();
  let notes = delivery.notes;
  if (step === "fail") {
    const line = `[Gagal kirim, dicatat ${user.fullName}: ${input.reason}]`;
    notes = notes ? `${notes}\n${line}` : line;
  }
  await tx.delivery.update({
    where: { id },
    data: {
      status: STEP_TARGET[step],
      ...(step === "depart" && { departedAt: now }),
      ...(step === "deliver" && { deliveredAt: now, recipientName: input.recipientName }),
      notes,
    },
  });
  if (step === "deliver") {
    await notifyDeliveryOutcome(tx, id, "delivered", user.id, input.recipientName ?? null);
  } else if (step === "fail") {
    await notifyDeliveryOutcome(tx, id, "failed", user.id, input.reason ?? null);
  }
  return delivery.salesOrderId;
}

/** The open note an order is moving through, if any. */
export function findOpenDelivery(tx: Tx, salesOrderId: string) {
  return tx.delivery.findFirst({
    where: { salesOrderId, status: { in: [...OPEN_DELIVERY_STATUSES] } },
    select: { id: true, number: true, status: true },
  });
}
