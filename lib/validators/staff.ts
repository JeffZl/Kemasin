import { z } from "zod";
import { ROLES } from "@/lib/permissions";
import { emailSchema } from "./auth";

const fullName = z
  .string()
  .trim()
  .min(2, "Nama minimal 2 karakter.")
  .max(100, "Nama terlalu panjang.");
export const phoneSchema = z
  .string()
  .trim()
  .max(20, "Nomor telepon terlalu panjang.")
  .regex(/^[0-9+\-\s]*$/, "Nomor telepon hanya boleh angka, spasi, + dan -.")
  .transform((v) => v || null);
const phone = phoneSchema;
const role = z.enum(ROLES, { error: "Pilih role." });

export const createStaffSchema = z.object({ fullName, email: emailSchema, phone, role });
export const updateStaffSchema = z.object({ id: z.uuid(), fullName, phone, role });
export const staffIdSchema = z.object({ id: z.uuid() });
