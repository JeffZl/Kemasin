import { z } from "zod";
import { decimalString, jsonField } from "./common";

export const targetsSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Bulan tidak valid."),
  targets: jsonField(
    z
      .array(
        z.object({
          salesId: z.uuid(),
          amount: z.union([
            z.literal("").transform(() => null),
            decimalString({ label: "Target", scale: 0, max: 1e13 }),
          ]),
        }),
      )
      .max(200),
    "Data target tidak valid.",
  ),
});
