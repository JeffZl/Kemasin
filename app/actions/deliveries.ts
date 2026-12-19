"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { createDelivery, stepDelivery, updateDelivery } from "@/lib/deliveries";
import { isDriver } from "@/lib/delivery-rules";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import {
  deliveryFormValues,
  deliverySchema,
  deliveryStepSchema,
  updateDeliverySchema,
  updateVehicleSchema,
  vehicleSchema,
} from "@/lib/validators/delivery";

// Creating and cancelling notes needs pengiriman:create (gudang, owner, admin). Moving a
// note along needs pengiriman:edit; drivers have it too, but only for their own notes.

function refresh(id?: string, salesOrderId?: string) {
  revalidatePath("/pengiriman");
  if (id) revalidatePath(`/pengiriman/${id}`);
  if (salesOrderId) {
    revalidatePath("/penjualan");
    revalidatePath(`/penjualan/${salesOrderId}`);
    revalidatePath("/stok", "layout");
    revalidatePath("/produk", "layout");
    revalidatePath("/invoice", "layout");
    revalidatePath("/piutang");
    revalidatePath("/customer", "layout");
  }
}

export async function createDeliveryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = deliverySchema.safeParse(deliveryFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    const user = await authorize("pengiriman", "create");
    ({ id } = await db.$transaction(async (tx) => createDelivery(tx, parsed.data, user)));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh(undefined, parsed.data.salesOrderId);
  redirect(`/pengiriman/${id}`);
}

export async function updateDeliveryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateDeliverySchema.safeParse({
    ...deliveryFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...fields } = parsed.data;

  const result = await runAction<undefined>(async () => {
    const user = await authorize("pengiriman", "edit");
    if (isDriver(user.role)) throw new ActionError("Driver tidak bisa mengubah surat jalan.");
    await db.$transaction(async (tx) => updateDelivery(tx, id, fields, user));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  refresh(id);
  redirect(`/pengiriman/${id}`);
}

const STEP_MESSAGES = {
  depart: "Barang berangkat. Stok sudah dikurangi.",
  deliver: "Barang terkirim. SO selesai dan invoice dibuat.",
  fail: "Pengiriman ditandai gagal. Buat surat jalan baru untuk mengirim ulang.",
  cancel: "Surat jalan dibatalkan.",
} as const;

export async function deliveryStepAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = deliveryStepSchema.safeParse({
    id: formData.get("id"),
    step: formData.get("step"),
    recipientName: formData.get("recipientName") ?? "",
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) {
    const unknownStep = parsed.error.issues.some((i) => i.path[0] === "step" || i.path[0] === "id");
    if (unknownStep) return { status: "error", message: "Permintaan tidak valid." };
    return validationError(parsed.error);
  }
  const input = parsed.data;

  return runAction(async () => {
    const user = await authorize("pengiriman", input.step === "cancel" ? "create" : "edit");
    const salesOrderId = await db.$transaction(async (tx) => stepDelivery(tx, input, user), {
      timeout: 20_000,
    });
    refresh(input.id, salesOrderId);
    return { status: "success", message: STEP_MESSAGES[input.step] };
  });
}

// --- Vehicles ------------------------------------------------------------------------

const PLATE_TAKEN: ActionState<never> = {
  status: "error",
  message: "Periksa kembali isian formulir.",
  fieldErrors: { plateNumber: ["Nomor polisi sudah terdaftar."] },
};

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function vehicleValues(formData: FormData) {
  return {
    plateNumber: formData.get("plateNumber") ?? "",
    name: formData.get("name") ?? "",
    capacityKg: formData.get("capacityKg") ?? "",
  };
}

function refreshVehicles() {
  revalidatePath("/pengiriman/kendaraan");
  revalidatePath("/pengiriman/baru");
}

export async function createVehicleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = vehicleSchema.safeParse(vehicleValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  return runAction(async () => {
    await authorize("pengiriman", "create");
    try {
      await db.vehicle.create({ data: parsed.data });
    } catch (error) {
      if (isUniqueViolation(error)) return PLATE_TAKEN;
      throw error;
    }
    refreshVehicles();
    return { status: "success", message: `Kendaraan ${parsed.data.plateNumber} ditambahkan.` };
  });
}

export async function updateVehicleAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateVehicleSchema.safeParse({
    ...vehicleValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;

  return runAction(async () => {
    const user = await authorize("pengiriman", "edit");
    if (isDriver(user.role)) throw new ActionError("Driver tidak bisa mengubah kendaraan.");
    try {
      const { count } = await db.vehicle.updateMany({ where: { id }, data });
      if (count === 0) throw new ActionError("Kendaraan tidak ditemukan.");
    } catch (error) {
      if (isUniqueViolation(error)) return PLATE_TAKEN;
      throw error;
    }
    refreshVehicles();
    return { status: "success", message: "Kendaraan disimpan." };
  });
}

/** A vehicle out on a trip can't be retired until the trip ends. */
export async function setVehicleActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Kendaraan tidak valid." };
  const active = formData.get("active") === "true";

  return runAction(async () => {
    await authorize("pengiriman", "create");
    if (!active) {
      const onTrip = await db.delivery.count({
        where: { vehicleId: parsed.data.id, status: "on_the_way" },
      });
      if (onTrip > 0) throw new ActionError("Kendaraan sedang dalam perjalanan.");
    }
    const { count } = await db.vehicle.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Kendaraan tidak ditemukan.");
    refreshVehicles();
    return {
      status: "success",
      message: active ? "Kendaraan diaktifkan." : "Kendaraan dinonaktifkan.",
    };
  });
}
