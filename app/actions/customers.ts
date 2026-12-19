"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextMasterCode } from "@/lib/master-code";
import { runAction } from "@/lib/run-action";
import { idSchema } from "@/lib/validators/product";
import {
  type CustomerInput,
  customerFormValues,
  customerSchema,
  updateCustomerSchema,
} from "@/lib/validators/customer";

/** The assigned sales must be an active sales account (or unchanged on edit). */
async function assertSales(salesId: string | null, currentSalesId?: string | null) {
  if (!salesId || salesId === currentSalesId) return;
  const sales = await db.profile.findUnique({
    where: { id: salesId },
    select: { role: true, isActive: true },
  });
  if (!sales || sales.role !== "sales" || !sales.isActive) {
    throw new ActionError("Sales yang dipilih tidak aktif. Muat ulang halaman.");
  }
}

/** A customer may keep a segment that was deactivated later, but new choices must be active. */
async function assertSegment(segmentId: string, currentSegmentId?: string) {
  if (segmentId === currentSegmentId) return;
  const segment = await db.customerSegment.findUnique({
    where: { id: segmentId },
    select: { isActive: true },
  });
  if (!segment?.isActive) throw new ActionError("Segmen tidak aktif. Muat ulang halaman.");
}

function customerData(input: CustomerInput) {
  return {
    name: input.name,
    segmentId: input.segmentId,
    contactName: input.contactName,
    phone: input.phone,
    email: input.email,
    address: input.address,
    city: input.city,
    npwp: input.npwp,
    creditLimit: input.creditLimit,
    paymentTermDays: input.paymentTermDays,
    salesId: input.salesId,
    notes: input.notes,
  };
}

export async function createCustomerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = customerSchema.safeParse(customerFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    await authorize("customer", "create");
    await assertSales(parsed.data.salesId);
    await assertSegment(parsed.data.segmentId);
    ({ id } = await db.$transaction(async (tx) =>
      tx.customer.create({
        data: { code: await nextMasterCode(tx, "customer"), ...customerData(parsed.data) },
        select: { id: true },
      }),
    ));
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/customer");
  redirect(`/customer/${id}`);
}

export async function updateCustomerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateCustomerSchema.safeParse({
    ...customerFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("customer", "edit");
    const current = await db.customer.findUnique({
      where: { id },
      select: { salesId: true, segmentId: true },
    });
    if (!current) throw new ActionError("Customer tidak ditemukan.");
    await assertSales(parsed.data.salesId, current.salesId);
    await assertSegment(parsed.data.segmentId, current.segmentId);
    await db.customer.update({ where: { id }, data: customerData(parsed.data) });
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/customer");
  revalidatePath(`/customer/${id}`);
  redirect(`/customer/${id}`);
}

/** "Delete" for customers: history stays, they leave the choice lists. */
export async function setCustomerActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Customer tidak valid." };
  const active = formData.get("active") === "true";

  return runAction(async () => {
    await authorize("customer", "delete");
    const { count } = await db.customer.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Customer tidak ditemukan.");
    revalidatePath("/customer");
    revalidatePath(`/customer/${parsed.data.id}`);
    return {
      status: "success",
      message: active ? "Customer diaktifkan kembali." : "Customer dinonaktifkan.",
    };
  });
}
