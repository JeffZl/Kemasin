import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, logout, sidebar } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");

test("signed-out visitors are sent to login and back to where they were going", async ({
  page,
}) => {
  await page.goto("/produk?q=kresek");
  await expect(page).toHaveURL(/\/login\?next=%2Fproduk%3Fq%3Dkresek/);

  await page.getByLabel("Email").fill(USERS.owner.email);
  await page.getByLabel("Password", { exact: true }).fill(STAFF_PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(/\/produk\?q=kresek$/);
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await login(page, USERS.owner.email, "bukan-password-ini-123");
  await expect(page.getByRole("alert")).toHaveText("Email atau password salah.");
  await expect(page).toHaveURL(/\/login/);
});

test("owner sees every module and can log out", async ({ page }) => {
  await login(page, USERS.owner.email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(sidebar(page).getByRole("link")).toHaveCount(16);
  await expect(sidebar(page).getByRole("link", { name: "Pengaturan" })).toBeVisible();
  await expect(page.getByText(USERS.owner.name)).toBeVisible();

  await logout(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("signed-in users are sent from /login to the dashboard", async ({ page }) => {
  await login(page, USERS.admin.email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("driver only sees their modules and is blocked elsewhere", async ({ page }) => {
  await login(page, USERS.driver.email);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(sidebar(page).getByRole("link")).toHaveText(["Dashboard", "Pengiriman"]);

  await page.goto("/produk");
  await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
  await page.goto("/pengaturan/staff");
  await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
});
