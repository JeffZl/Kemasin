import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { STAFF_PASSWORD, USERS, login, logout } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const email = `e2e-${Date.now()}@sjp.test`;
const name = "Staff Uji E2E";
let temporaryPassword = "";
const newPassword = "PasswordBaru123";

// Remove the temporary account from Auth and profiles, whatever happened.
test.afterAll(async () => {
  const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await db.connect();
  const { rows } = await db.query<{ id: string }>("select id from profiles where email = $1", [
    email,
  ]);
  await db.query("delete from profiles where email = $1", [email]);
  await db.end();
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );
  for (const { id } of rows) await admin.auth.admin.deleteUser(id);
});

test("owner creates a staff account and gets a one-time temporary password", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/pengaturan/staff/baru");
  await page.getByLabel("Nama lengkap").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Role").selectOption("gudang");
  await page.getByRole("button", { name: "Buat akun" }).click();

  const password = page.getByTestId("temporary-password");
  await expect(password).toBeVisible();
  temporaryPassword = (await password.textContent())?.trim() ?? "";
  expect(temporaryPassword).toMatch(/^[A-Za-z2-9]{12}$/);

  await page.getByRole("link", { name: "Selesai" }).click();
  await page.getByRole("searchbox", { name: "Cari nama atau email" }).fill(email);
  await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
  await expect(page.getByText("Belum ganti password")).toBeVisible();
  await logout(page);
});

test("new staff must change the temporary password before using the app", async ({ page }) => {
  await login(page, email, temporaryPassword);
  await expect(page).toHaveURL(/\/ganti-password$/);

  // Every page sends them back until the password is changed.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/ganti-password$/);

  await page.getByLabel("Password baru").fill(newPassword);
  await page.getByLabel("Ulangi password baru").fill("Berbeda123");
  await page.getByRole("button", { name: "Simpan password" }).click();
  await expect(page.getByText("Konfirmasi password tidak sama.")).toBeVisible();

  await page.getByLabel("Password baru").fill(newPassword);
  await page.getByLabel("Ulangi password baru").fill(newPassword);
  await page.getByRole("button", { name: "Simpan password" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(name)).toBeVisible();
});

test("a deactivated account can no longer sign in", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/pengaturan/staff");
  await page.getByRole("searchbox", { name: "Cari nama atau email" }).fill(email);
  await page.getByRole("link", { name: new RegExp(name) }).click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Akun dinonaktifkan.")).toBeVisible();
  await logout(page);

  await login(page, email, newPassword);
  await expect(page.getByRole("alert")).toContainText("dinonaktifkan");
  await expect(page).toHaveURL(/\/login/);
});

test("admin cannot open an owner's account settings", async ({ page }) => {
  await login(page, USERS.admin.email);
  await page.goto("/pengaturan/staff?role=owner");
  await page.getByRole("link", { name: new RegExp(USERS.owner.name) }).click();
  await expect(page.getByText("Hanya owner yang dapat mengubah akun owner.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Simpan perubahan" })).toHaveCount(0);
});
