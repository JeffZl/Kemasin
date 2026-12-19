import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const name = `Toko Uji E2E ${Date.now()}`;

// Customers created here have no transactions, so they can be deleted.
test.afterAll(async () => {
  await withDb((db) => db.query("delete from customers where name like 'Toko Uji E2E %'"));
});

test("owner creates a customer with an automatic code", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/customer/baru");
  await page.getByLabel("Nama toko / perusahaan").fill(name);
  await page.getByLabel("Segmen").selectOption({ label: "Grosir" });
  await page.getByLabel("Kota").fill("Bekasi");
  await page.getByLabel("NPWP").fill("12.345");
  await page.getByLabel("Limit kredit (Rp)").fill("5000000");
  await page.getByLabel("Termin pembayaran (hari)").fill("30");
  await page.getByLabel("Sales").selectOption({ label: USERS.sales.name });
  await page.getByRole("button", { name: "Simpan customer" }).click();

  // A bad NPWP is rejected without losing the other fields.
  await expect(page.getByText("NPWP harus 15 atau 16 digit angka.")).toBeVisible();
  await expect(page.getByLabel("Nama toko / perusahaan")).toHaveValue(name);
  await page.getByLabel("NPWP").fill("01.234.567.8-901.000");
  await page.getByRole("button", { name: "Simpan customer" }).click();

  await expect(page).toHaveURL(/\/customer\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText(/CUS-\d{3,}/).first()).toBeVisible();
  await expect(page.getByText("01.234.567.8-901.000")).toBeVisible();
  await expect(page.getByTestId("credit-card")).toContainText(/Rp\s?5\.000\.000/);
});

test("segment tabs and search filter the list", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/customer");
  await page.getByRole("link", { name: "Grosir" }).click();
  await expect(page).toHaveURL(/segmen=[0-9a-f-]{36}/);
  await page.getByRole("searchbox", { name: "Cari nama, kode, kontak, kota" }).fill(name);
  await expect(page.getByRole("row", { name: new RegExp(name) })).toBeVisible();

  await page.getByRole("link", { name: "Retail" }).click();
  await expect(page.getByText("Tidak ada customer yang cocok")).toBeVisible();
});

test("sales sees every customer and is the default sales for new ones", async ({ page }) => {
  const other = await withDb(async (db) => {
    const { rows } = await db.query<{ name: string }>(
      `select c.name from customers c join profiles p on p.id = c."salesId"
       where p.email = 'sales2@sjp.test' order by c.name limit 1`,
    );
    return rows[0]?.name;
  });
  test.skip(!other, "no customer assigned to sales2 in the seed");

  await login(page, USERS.sales.email);
  await page.goto(`/customer?q=${encodeURIComponent(other!)}`);
  await expect(page.getByRole("row", { name: new RegExp(other!) })).toBeVisible();

  await page.goto("/customer/baru");
  await expect(page.getByLabel("Sales")).toHaveValue(/[0-9a-f-]{36}/);
  await expect(page.getByLabel("Sales").locator("option:checked")).toHaveText(USERS.sales.name);
});

test("the Piutang tab shows open invoices with their aging", async ({ page }) => {
  const id = await withDb(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `select "customerId" id from invoices where status in ('unpaid', 'partial') limit 1`,
    );
    return rows[0]?.id;
  });
  test.skip(!id, "no open invoices in the seed");

  await login(page, USERS.owner.email);
  await page.goto(`/customer/${id}?tab=piutang`);
  await expect(page.getByText("Total piutang")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: /INV\// }).first()).toBeVisible();
});

test("owner deactivates the customer", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/customer?q=${encodeURIComponent(name)}`);
  await page.getByRole("link", { name: new RegExp(name) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Customer dinonaktifkan.")).toBeVisible();
});
