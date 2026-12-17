"use server";

import { redirect } from "next/navigation";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { HOME_PATH, LOGIN_PATH, safeNextPath } from "@/lib/routes";
import { runAction } from "@/lib/run-action";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { changePasswordSchema, loginSchema } from "@/lib/validators/auth";

function loginErrorMessage(error: { code?: string; status?: number; message: string }) {
  if (error.code === "invalid_credentials") return "Email atau password salah.";
  if (error.code === "user_banned") return "Akun Anda dinonaktifkan. Hubungi admin.";
  if (error.status === 429)
    return "Terlalu banyak percobaan masuk. Tunggu beberapa menit lalu coba lagi.";
  return "Tidak dapat masuk saat ini. Coba lagi beberapa saat lagi.";
}

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return validationError(parsed.error);

  const target = await runAction<string>(async () => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error || !data.user) throw new ActionError(loginErrorMessage(error ?? { message: "" }));

    const profile = await db.profile.findUnique({
      where: { id: data.user.id },
      select: { isActive: true, mustChangePassword: true },
    });
    if (!profile || !profile.isActive) {
      await supabase.auth.signOut();
      throw new ActionError("Akun Anda belum aktif atau sudah dinonaktifkan. Hubungi admin.");
    }

    return {
      status: "success",
      data: profile.mustChangePassword ? "/ganti-password" : safeNextPath(parsed.data.next),
    };
  });

  if (target.status === "error") return target;
  redirect(target.status === "success" && target.data ? target.data : HOME_PATH);
}

export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect(LOGIN_PATH);
}

export async function changePasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = changePasswordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return validationError(parsed.error);

  const result = await runAction(async () => {
    const session = await getSession();
    if (session.status !== "ok")
      throw new ActionError("Sesi Anda berakhir. Silakan masuk kembali.");

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (error.code === "same_password") {
        throw new ActionError("Password baru harus berbeda dari password sebelumnya.");
      }
      if (error.code === "weak_password") {
        throw new ActionError(
          "Password terlalu lemah. Gunakan kombinasi huruf dan angka yang lebih panjang.",
        );
      }
      throw error;
    }

    await db.profile.update({
      where: { id: session.user.id },
      data: { mustChangePassword: false },
    });
    return { status: "success" };
  });

  if (result.status !== "success") return result;
  redirect(HOME_PATH);
}
