import { z } from "zod";

export const PASSWORD_MIN = 8;

/** Trims and lowercases before validating, so " Owner@SJP.test " is accepted. */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Masukkan email yang valid."));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Masukkan password."),
  next: z.string().optional(),
});

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password minimal ${PASSWORD_MIN} karakter.`)
  .max(72, "Password maksimal 72 karakter.")
  .regex(/[a-z]/i, "Password harus mengandung huruf.")
  .regex(/[0-9]/, "Password harus mengandung angka.");

export const changePasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Konfirmasi password tidak sama.",
  });
