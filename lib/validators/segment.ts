import { z } from "zod";
import { SEGMENT_COLORS } from "@/lib/customer";

export const segmentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama segmen minimal 2 karakter.")
    .max(40, "Nama segmen maksimal 40 karakter."),
  color: z.enum(SEGMENT_COLORS, { error: "Pilih warna." }),
});

export const updateSegmentSchema = segmentSchema.extend({ id: z.uuid() });
