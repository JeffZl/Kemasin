import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const name = `PT Uji E2E ${Date.now()}`;

test.afterAll(async () => {
  await withDb((db) => db.query("delete from suppliers where name like 'PT Uji E2E %'"));
});

test("owner creates a supplier with an automatic code", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/supplier/baru");
  await page.getByLabel("Nama supplier / pabrik").fill(name);
  await page.getByLabel("Kota").fill("Tangerang");
  await page.getByLabel("Termin pembayaran (hari)").fill("45");
  await page.getByRole("button", { name: "Simpan supplier" }).click();

  await expect(page).toHaveURL(/\/supplier\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText(/SUP-\d{3,}/).first()).toBeVisible();
  await expect(page.getByText("45 hari")).toBeVisible();
  await expect(page.getByText("Belum ada PO ke supplier ini.")).toBeVisible();
});

test("a seeded supplier shows its PO history", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/supplier?q=SUP-001");
  await page.getByRole("link", { name: /SUP-001/ }).click();
  await expect(page.getByRole("heading", { name: "Riwayat PO" })).toBeVisible();
});

test("finance can view suppliers but not add them", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto("/supplier");
  await expect(page.getByRole("link", { name: /SUP-001/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tambah supplier" })).toHaveCount(0);
  await page.goto("/supplier/baru");
  await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
});

test("owner deactivates the supplier", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/supplier?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name: new RegExp(name) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Supplier dinonaktifkan.")).toBeVisible();
});
