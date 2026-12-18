"use server";

import { revalidatePath } from "next/cache";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { runAction } from "@/lib/run-action";
import { parseMonth } from "@/lib/sales-team-rules";
import { targetsSchema } from "@/lib/validators/sales-target";

/** Saves one month's targets; an empty amount removes that person's target. */
export async function saveTargetsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = targetsSchema.safeParse({
    month: formData.get("month"),
    targets: formData.get("targets") ?? "[]",
  });
  if (!parsed.success) return validationError(parsed.error);
  const { year, month } = parseMonth(parsed.data.month, { year: 0, month: 0 });

  return runAction(async () => {
    await authorize("sales_team", "edit");
    const ids = parsed.data.targets.map((t) => t.salesId);
    const valid = await db.profile.count({ where: { id: { in: ids }, role: "sales" } });
    if (valid !== new Set(ids).size) throw new ActionError("Ada sales yang tidak ditemukan.");

    await db.$transaction(
      parsed.data.targets.map(({ salesId, amount }) =>
        amount === null
          ? db.salesTarget.deleteMany({ where: { salesId, year, month } })
          : db.salesTarget.upsert({
              where: { salesId_year_month: { salesId, year, month } },
              create: { salesId, year, month, targetAmount: amount },
              update: { targetAmount: amount },
            }),
      ),
    );
    revalidatePath("/sales-team", "layout");
    revalidatePath("/dashboard");
    return { status: "success", message: "Target disimpan." };
  });
}
