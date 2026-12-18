import { z } from "zod";
import { optionalText } from "./common";
import { isoDateSchema } from "./sales-order";

const optionalId = (message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.uuid(message).nullable());

const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const fields = {
  driverId: optionalId("Pilih driver."),
  vehicleId: optionalId("Pilih kendaraan."),
  scheduledDate: isoDateSchema,
  eta: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(z.string().regex(DATETIME_RE, "Isi perkiraan tiba dengan tanggal dan jam.").nullable()),
  address: z
    .string()
    .trim()
    .min(5, "Isi alamat pengiriman (minimal 5 karakter).")
    .max(300, "Alamat maksimal 300 karakter."),
  notes: optionalText(1000, "Catatan"),
};

const etaAfterSchedule = {
  check: (v: { eta: string | null; scheduledDate: string }) =>
    !v.eta || v.eta.slice(0, 10) >= v.scheduledDate,
  params: { path: ["eta"], message: "Perkiraan tiba tidak boleh sebelum tanggal kirim." },
};

export const deliverySchema = z
  .object({ salesOrderId: z.uuid("Pilih sales order."), ...fields })
  .refine(etaAfterSchedule.check, etaAfterSchedule.params);

export const updateDeliverySchema = z
  .object({ id: z.uuid(), ...fields })
  .refine(etaAfterSchedule.check, etaAfterSchedule.params);

export type DeliveryInput = z.infer<typeof deliverySchema>;
export type DeliveryFields = Omit<DeliveryInput, "salesOrderId">;

export function deliveryFormValues(formData: FormData) {
  const get = (key: string) => String(formData.get(key) ?? "");
  return {
    salesOrderId: get("salesOrderId"),
    driverId: get("driverId"),
    vehicleId: get("vehicleId"),
    scheduledDate: get("scheduledDate"),
    eta: get("eta"),
    address: get("address"),
    notes: get("notes"),
  };
}

export const deliveryStepSchema = z.discriminatedUnion("step", [
  z.object({ id: z.uuid(), step: z.literal("depart") }),
  z.object({ id: z.uuid(), step: z.literal("cancel") }),
  z.object({
    id: z.uuid(),
    step: z.literal("deliver"),
    recipientName: z
      .string()
      .trim()
      .min(2, "Isi nama penerima barang.")
      .max(100, "Nama penerima maksimal 100 karakter."),
  }),
  z.object({
    id: z.uuid(),
    step: z.literal("fail"),
    reason: z
      .string()
      .trim()
      .min(5, "Tulis alasan gagal kirim (minimal 5 karakter).")
      .max(300, "Alasan maksimal 300 karakter."),
  }),
]);

export type DeliveryStepInput = z.infer<typeof deliveryStepSchema>;

const vehicleFields = {
  plateNumber: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(3, "Isi nomor polisi.")
        .max(15, "Nomor polisi maksimal 15 karakter.")
        .regex(/^[A-Z]{1,2} \d{1,4}( [A-Z]{1,3})?$/, "Format nomor polisi mis. B 1234 KTA."),
    ),
  name: z
    .string()
    .trim()
    .min(2, "Isi nama atau jenis kendaraan.")
    .max(100, "Nama maksimal 100 karakter."),
  capacityKg: z
    .string()
    .trim()
    .transform((v) => v || null)
    .pipe(
      z
        .string()
        .regex(/^\d{1,8}(\.\d{1,2})?$/, "Kapasitas harus angka (kg).")
        .nullable(),
    ),
};

export const vehicleSchema = z.object(vehicleFields);
export const updateVehicleSchema = z.object({ id: z.uuid(), ...vehicleFields });
