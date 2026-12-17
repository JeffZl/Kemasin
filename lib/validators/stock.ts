import { z } from "zod";
import { decimalString, optionalText } from "./common";

export const adjustmentSchema = z.object({
  productId: z.uuid("Pilih produk."),
  warehouseId: z.uuid("Pilih gudang."),
  countedQuantity: decimalString({ label: "Jumlah hasil hitung", scale: 3, max: 1e11 }),
  reason: z
    .string()
    .trim()
    .min(3, "Tulis alasan penyesuaian (minimal 3 karakter).")
    .max(200, "Alasan maksimal 200 karakter."),
});

const warehouseFields = {
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Kode minimal 2 karakter.")
    .max(20, "Kode maksimal 20 karakter.")
    .regex(/^[A-Z0-9][A-Z0-9\-_]*$/, "Kode hanya boleh huruf, angka, - dan _"),
  name: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(100, "Nama maksimal 100 karakter."),
  address: optionalText(300, "Alamat"),
};

export const warehouseSchema = z.object(warehouseFields);
export const updateWarehouseSchema = z.object({ id: z.uuid(), ...warehouseFields });
