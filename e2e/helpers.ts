import { expect, type Page } from "@playwright/test";

export const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? "";

export const USERS = {
  owner: { email: "owner@sjp.test", name: "Hendra Wijaya" },
  admin: { email: "admin@sjp.test", name: "Rina Kusuma" },
  driver: { email: "driver1@sjp.test", name: "Joko Susilo" },
  sales: { email: "sales1@sjp.test", name: "Dewi Anggraini" },
  gudang: { email: "gudang@sjp.test", name: "Agus Santoso" },
  finance: { email: "finance@sjp.test", name: "Sri Wahyuni" },
  purchasing: { email: "purchasing@sjp.test", name: "Yusuf Hidayat" },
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

/** A direct database connection for test setup and cleanup (staging only). */
export async function withDb<T>(fn: (db: import("pg").Client) => Promise<T>): Promise<T> {
  const { default: pg } = await import("pg");
  const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}
