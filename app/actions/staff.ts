"use server";

import { revalidatePath } from "next/cache";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { generateTemporaryPassword } from "@/lib/password";
import { runAction } from "@/lib/run-action";
import { assignableRoles, staffChangeError } from "@/lib/staff-rules";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createStaffSchema, staffIdSchema, updateStaffSchema } from "@/lib/validators/staff";

/** Staff management needs pengaturan:edit (owner and admin by default). */
const requireStaffManager = () => authorize("pengaturan", "edit");

const BAN_FOREVER = "876000h"; // ~100 years; "none" lifts it.

async function loadTarget(id: string) {
  const target = await db.profile.findUnique({
    where: { id },
    select: { id: true, role: true, email: true, isActive: true },
  });
  if (!target) throw new ActionError("Staff tidak ditemukan.");
  return target;
}

function refresh(id?: string) {
  revalidatePath("/pengaturan/staff");
  if (id) revalidatePath(`/pengaturan/staff/${id}`);
}

export type TemporaryPassword = { email: string; temporaryPassword: string };

export async function createStaffAction(
  _prev: ActionState<TemporaryPassword>,
  formData: FormData,
): Promise<ActionState<TemporaryPassword>> {
  const parsed = createStaffSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    role: formData.get("role"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const input = parsed.data;

  return runAction(async () => {
    const actor = await requireStaffManager();
    if (!assignableRoles(actor.role).includes(input.role)) {
      throw new ActionError("Hanya owner yang dapat membuat akun owner.");
    }

    if (await db.profile.findUnique({ where: { email: input.email }, select: { id: true } })) {
      throw new ActionError("Email sudah terdaftar.");
    }

    const temporaryPassword = generateTemporaryPassword();
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: input.email,
      password: temporaryPassword,
      email_confirm: true,
      user_metadata: { full_name: input.fullName },
    });
    if (error || !data.user) {
      if (error?.code === "email_exists") throw new ActionError("Email sudah terdaftar.");
      throw error ?? new Error("createUser returned no user");
    }

    try {
      await db.profile.create({
        data: {
          id: data.user.id,
          email: input.email,
          fullName: input.fullName,
          phone: input.phone,
          role: input.role,
          mustChangePassword: true,
        },
      });
    } catch (e) {
      // Keep Auth and profiles in step: undo the Auth user if the profile failed.
      await admin.auth.admin.deleteUser(data.user.id);
      throw e;
    }

    refresh();
    return {
      status: "success",
      message: `Akun ${input.fullName} berhasil dibuat.`,
      data: { email: input.email, temporaryPassword },
    };
  });
}

export async function updateStaffAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateStaffSchema.safeParse({
    id: formData.get("id"),
    fullName: formData.get("fullName"),
    phone: formData.get("phone") ?? "",
    role: formData.get("role"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const input = parsed.data;

  return runAction(async () => {
    const actor = await requireStaffManager();
    const target = await loadTarget(input.id);
    const error = staffChangeError(actor, target, "role", input.role);
    if (error) throw new ActionError(error);

    await db.profile.update({
      where: { id: target.id },
      data: { fullName: input.fullName, phone: input.phone, role: input.role },
    });
    refresh(target.id);
    return { status: "success", message: "Perubahan disimpan." };
  });
}

export async function resetStaffPasswordAction(
  _prev: ActionState<TemporaryPassword>,
  formData: FormData,
): Promise<ActionState<TemporaryPassword>> {
  const parsed = staffIdSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return validationError(parsed.error);

  return runAction(async () => {
    const actor = await requireStaffManager();
    const target = await loadTarget(parsed.data.id);
    const error = staffChangeError(actor, target, "reset-password");
    if (error) throw new ActionError(error);

    const temporaryPassword = generateTemporaryPassword();
    const { error: authError } = await createSupabaseAdminClient().auth.admin.updateUserById(
      target.id,
      { password: temporaryPassword },
    );
    if (authError) throw authError;
    // Forces a password change on the next request, even in an existing session.
    await db.profile.update({ where: { id: target.id }, data: { mustChangePassword: true } });

    refresh(target.id);
    return {
      status: "success",
      message: "Password sementara baru dibuat.",
      data: { email: target.email, temporaryPassword },
    };
  });
}

export async function setStaffActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = staffIdSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return validationError(parsed.error);
  const activate = formData.get("active") === "true";

  return runAction(async () => {
    const actor = await requireStaffManager();
    const target = await loadTarget(parsed.data.id);
    if (!activate) {
      const error = staffChangeError(actor, target, "deactivate");
      if (error) throw new ActionError(error);
    } else if (target.role === "owner" && actor.role !== "owner") {
      throw new ActionError("Hanya owner yang dapat mengubah akun owner.");
    }

    // Block sign-in at Supabase too; getSession() also rejects inactive profiles
    // immediately, so existing sessions stop working on their next request.
    const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(target.id, {
      ban_duration: activate ? "none" : BAN_FOREVER,
    });
    if (error) throw error;
    await db.profile.update({ where: { id: target.id }, data: { isActive: activate } });

    refresh(target.id);
    return {
      status: "success",
      message: activate ? "Akun diaktifkan kembali." : "Akun dinonaktifkan.",
    };
  });
}
