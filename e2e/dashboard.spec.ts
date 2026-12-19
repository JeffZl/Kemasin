import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// An invoice overdue since 2020 is always the oldest, so it heads the overdue list.
const stamp = Date.now();
const code = `E2E-DB-${stamp}`;
const customerName = `Toko Dashboard E2E ${stamp}`;
const soNumber = `SO-E2E-DB-${stamp}`;
const invoiceNumber = `INV-E2E-DB-${stamp}`;

test.beforeAll(async () => {
  await withDb(async (db) => {
    const owner = `(select id from profiles where email = '${USERS.owner.email}')`;
    const customerId = (
      await db.query<{ id: string }>(
        `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
         values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now()) returning id`,
        [code, customerName],
      )
    ).rows[0].id;
    const soId = (
      await db.query<{ id: string }>(
        `insert into sales_orders (id, number, "customerId", "warehouseId", status, "orderDate", "includeTax",
           "taxRate", subtotal, "taxAmount", total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, (select id from warehouses where code = 'GDG-UTM'), 'completed',
           '2019-12-01', false, 0, 123456, 0, 123456, ${owner}, now()) returning id`,
        [soNumber, customerId],
      )
    ).rows[0].id;
    await db.query(
      `insert into invoices (id, number, "salesOrderId", "customerId", status, "issueDate", "dueDate", subtotal,
         "taxAmount", total, "paidAmount", "createdById", "updatedAt")
       values (gen_random_uuid(), $1, $2, $3, 'unpaid', '2019-12-01', '2020-01-01', 123456, 0, 123456, 0,
         ${owner}, now())`,
      [invoiceNumber, soId, customerId],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from invoices where number = $1`, [invoiceNumber]);
    await db.query(`delete from sales_orders where number = $1`, [soNumber]);
    await db.query(`delete from customers where code = $1`, [code]);
  });
});

test("owner sees every summary and the oldest overdue invoice first", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/dashboard");
  await expect(page.getByTestId("greeting")).toContainText("Hendra");
  for (const id of [
    "stat-sales",
    "stat-receivables",
    "stat-purchases",
    "stat-low-stock",
    "stat-preorders",
    "stat-deliveries",
  ]) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId("attention")).toContainText("invoice lewat jatuh tempo");
  const first = page.getByTestId("overdue-invoice").first();
  await expect(first).toContainText(customerName);
  await expect(first).toContainText(/Rp\s?123\.456/);
  await first.click();
  await expect(page).toHaveURL(/\/invoice\//);
  await expect(page.getByText(invoiceNumber).first()).toBeVisible();
});

test("a sales person sees their own target, not purchasing", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/dashboard");
  await expect(page.getByTestId("stat-my-target")).toBeVisible();
  await expect(page.getByTestId("stat-sales")).toBeVisible();
  await expect(page.getByTestId("stat-purchases")).toHaveCount(0);
});

test("a driver sees only their deliveries", async ({ page }) => {
  await login(page, USERS.driver.email);
  await page.goto("/dashboard");
  await expect(page.getByTestId("stat-deliveries")).toContainText("Pengiriman saya");
  await expect(page.getByTestId("stat-sales")).toHaveCount(0);
  await expect(page.getByTestId("stat-receivables")).toHaveCount(0);
  await expect(page.getByTestId("overdue-invoices")).toHaveCount(0);
});
