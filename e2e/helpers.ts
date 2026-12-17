import { expect, type Page } from "@playwright/test";

export const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? "";

export const USERS = {
  owner: { email: "owner@sjp.test", name: "Hendra Wijaya" },
  admin: { email: "admin@sjp.test", name: "Rina Kusuma" },
  driver: { email: "driver1@sjp.test", name: "Joko Susilo" },
} as const;

export async function login(page: Page, email: string, password = STAFF_PASSWORD, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Masuk" }).click();
}

export async function logout(page: Page) {
  await page.getByTestId("user-menu").click();
  await page.getByRole("menuitem", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login/);
}

export function sidebar(page: Page) {
  return page.getByRole("navigation", { name: "Menu utama" });
}
