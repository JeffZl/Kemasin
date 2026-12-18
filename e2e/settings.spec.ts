import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, sidebar, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// Settings are shared by every test, so the originals are put back afterwards.
let savedSettings: { key: string; value: unknown }[] = [];
let savedPhone: string | null = null;

test.beforeAll(async () => {
  await withDb(async (db) => {
    savedSettings = (await db.query(`select key, value from settings`)).rows;
    savedPhone = (
      await db.query(`select phone from profiles where email = $1`, [USERS.finance.email])
    ).rows[0].phone;
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from settings where key in ('company', 'general')`);
    for (const s of savedSettings.filter((s) => ["company", "general"].includes(s.key))) {
      await db.query(`insert into settings (key, value, "updatedAt") values ($1, $2, now())`, [
        s.key,
        JSON.stringify(s.value),
      ]);
    }
    await db.query(`update profiles set phone = $2 where email = $1`, [
      USERS.finance.email,
      savedPhone,
    ]);
  });
});

test("admin edits company data; NPWP is checked", async ({ page }) => {
  await login(page, USERS.admin.email);
  await page.goto("/pengaturan/perusahaan");
  await expect(page.getByRole("link", { name: "Hak akses" })).toHaveCount(0);
  await page.getByLabel("Nama perusahaan").fill("SJP Distributor Plastik E2E");
  await page.getByLabel("NPWP").fill("1234");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("NPWP harus 15 atau 16 digit.")).toBeVisible();

  await page.getByLabel("NPWP").fill("01.234.567.8-901.000");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Pengaturan disimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Nama perusahaan")).toHaveValue("SJP Distributor Plastik E2E");
  await expect(page.getByLabel("NPWP")).toHaveValue("012345678901000");

  await page.goto("/pengaturan/hak-akses");
  await expect(page.getByText("Anda tidak memiliki akses", { exact: false })).toBeVisible();
});

test("the default payment term fills new customers", async ({ page }) => {
  await login(page, USERS.admin.email);
  await page.goto("/pengaturan");
  await page.getByLabel("Termin customer baru (hari)").fill("45");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Pengaturan disimpan.")).toBeVisible();
  await page.goto("/customer/baru");
  await expect(page.getByLabel("Termin pembayaran (hari)")).toHaveValue("45");
});

test("owner grants a module and it shows up for that role at once", async ({ page }) => {
  const cell = "Purchasing Piutang Lihat";
  await login(page, USERS.owner.email);
  await page.goto("/pengaturan/hak-akses");
  await page.getByRole("tab", { name: /Purchasing/ }).click();
  await expect(page.getByLabel(cell)).not.toBeChecked();
  await page.getByLabel(cell).check();
  await page.getByRole("button", { name: "Simpan hak akses" }).click();
  await expect(page.getByText("Hak akses disimpan.", { exact: false })).toBeVisible();
  await page.context().clearCookies();

  await login(page, USERS.purchasing.email);
  await expect(sidebar(page).getByRole("link", { name: "Piutang" })).toBeVisible();
  await page.context().clearCookies();

  // Put it back through the app, so the permission cache is refreshed too.
  await login(page, USERS.owner.email);
  await page.goto("/pengaturan/hak-akses");
  await page.getByRole("tab", { name: /Purchasing/ }).click();
  await page.getByLabel(cell).uncheck();
  await page.getByRole("button", { name: "Simpan hak akses" }).click();
  await expect(page.getByText("Hak akses disimpan.", { exact: false })).toBeVisible();
  await page.context().clearCookies();

  await login(page, USERS.purchasing.email);
  await expect(sidebar(page).getByRole("link", { name: "Pembelian" })).toBeVisible();
  await expect(sidebar(page).getByRole("link", { name: "Piutang" })).toHaveCount(0);
});

test("any staff member edits their own profile", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto("/akun");
  await expect(page.getByText(USERS.finance.email)).toBeVisible();
  await page.getByLabel("Telepon").fill("0812 3456 7890");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Profil disimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Telepon")).toHaveValue("0812 3456 7890");
});
