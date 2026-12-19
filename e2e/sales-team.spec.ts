import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// A month nobody else uses, so the numbers are only this test's.
const MONTH = "2030-01";
const stamp = Date.now();
const code = `E2E-ST-${stamp}`;
const soNumber = `SO-E2E-ST-${stamp}`;
let otherSalesId = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    otherSalesId = (
      await db.query<{ id: string }>(`select id from profiles where email = 'sales2@sjp.test'`)
    ).rows[0].id;
    await db.query(`delete from sales_targets where year = 2030 and month = 1`);
    const c = await db.query<{ id: string }>(
      `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
       values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now()) returning id`,
      [code, `Toko Target E2E ${stamp}`],
    );
    await db.query(
      `insert into sales_orders (id, number, "customerId", "salesId", "warehouseId", status, "orderDate", "includeTax",
         "taxRate", subtotal, "taxAmount", total, "createdById", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from profiles where email = $3),
         (select id from warehouses where code = 'GDG-UTM'), 'confirmed', '2030-01-15', false, 0,
         1000000, 0, 1000000, (select id from profiles where email = $3), now())`,
      [soNumber, c.rows[0].id, USERS.sales.email],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from sales_targets where year = 2030 and month = 1`);
    await db.query(`delete from sales_orders where number = $1`, [soNumber]);
    await db.query(`delete from customers where code = $1`, [code]);
  });
});

test("owner sets the month's targets", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/sales-team/target?bulan=${MONTH}`);
  await expect(page.getByTestId("month-label")).toHaveText("Januari 2030");
  await page.getByLabel(`Target ${USERS.sales.name}`).fill("4000000");
  await expect(page.getByTestId("target-total")).toHaveText(/Rp\s?4\.000\.000/);
  await page.getByRole("button", { name: "Simpan target" }).click();
  await expect(page.getByText("Target disimpan.")).toBeVisible();
});

test("the ranking shows sales against target", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/sales-team?bulan=${MONTH}`);
  await expect(page.getByTestId("team-sales")).toHaveText(/Rp\s?1\.000\.000/);
  const first = page.getByTestId("ranking-row").first();
  await expect(first).toContainText(USERS.sales.name);
  await expect(first.locator("td").first()).toHaveText("1");
  await expect(first).toContainText("25%");

  await first.getByRole("link", { name: USERS.sales.name }).click();
  await expect(page.getByRole("heading", { name: USERS.sales.name })).toBeVisible();
  await expect(page.getByTestId("person-order")).toHaveCount(1);
  await expect(page.getByTestId("person-order")).toContainText(soNumber);
});

test("a sales person sees the ranking but only their own page", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto(`/sales-team?bulan=${MONTH}`);
  await expect(page.getByTestId("ranking-row").filter({ hasText: "Anda" })).toContainText(
    USERS.sales.name,
  );
  await expect(page.getByRole("link", { name: "Atur target" })).toHaveCount(0);
  await page.goto(`/sales-team/${otherSalesId}?bulan=${MONTH}`);
  await expect(page.getByText("Halaman tidak ditemukan")).toBeVisible();
  await page.goto(`/sales-team/target?bulan=${MONTH}`);
  await expect(page.getByText("Anda tidak memiliki akses", { exact: false })).toBeVisible();
});
