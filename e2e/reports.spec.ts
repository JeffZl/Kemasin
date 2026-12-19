import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// March 2031 is otherwise empty, so every number on the page comes from this setup.
const MONTH = "2031-03";
const stamp = Date.now();
const sku = `E2E-LAP-${stamp}`;
const productName = `Produk Laporan E2E ${stamp}`;
const code = `E2E-LAP-${stamp}`;
const customerName = `Toko Laporan E2E ${stamp}`;
const soNumber = `SO-E2E-L-${stamp}`;
const poNumber = `PO-E2E-L-${stamp}`;
const returnNumber = `RC-E2E-L-${stamp}`;

test.beforeAll(async () => {
  await withDb(async (db) => {
    const owner = `(select id from profiles where email = '${USERS.owner.email}')`;
    const wh = `(select id from warehouses where code = 'GDG-UTM')`;
    const productId = (
      await db.query<{ id: string }>(
        `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
         values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 100000, 50000, now())
         returning id`,
        [sku, productName],
      )
    ).rows[0].id;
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
        `insert into sales_orders (id, number, "customerId", "salesId", "warehouseId", status, "orderDate", "includeTax",
           "taxRate", subtotal, "taxAmount", total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, (select id from profiles where email = $3), ${wh}, 'completed',
           '2031-03-10', false, 0, 1000000, 0, 1000000, ${owner}, now()) returning id`,
        [soNumber, customerId, USERS.sales.email],
      )
    ).rows[0].id;
    await db.query(
      `insert into sales_order_items (id, "salesOrderId", "productId", quantity, "unitPrice", "lineTotal")
       values (gen_random_uuid(), $1, $2, 10, 100000, 1000000)`,
      [soId, productId],
    );
    await db.query(
      `insert into returns (id, number, type, "customerId", "salesOrderId", "warehouseId", status, "returnDate",
         reason, "totalAmount", "createdById", "updatedAt")
       values (gen_random_uuid(), $1, 'customer', $2, $3, ${wh}, 'completed', '2031-03-20', 'Uji laporan', 100000,
         ${owner}, now())`,
      [returnNumber, customerId, soId],
    );
    await db.query(
      `insert into purchase_orders (id, number, "supplierId", "warehouseId", status, "orderDate", "includeTax", "taxRate",
         subtotal, "taxAmount", total, "createdById", "updatedAt")
       values (gen_random_uuid(), $1, (select id from suppliers order by code limit 1), ${wh}, 'ordered', '2031-03-05',
         false, 0, 500000, 0, 500000, ${owner}, now())`,
      [poNumber],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from returns where number = $1`, [returnNumber]);
    await db.query(`delete from purchase_orders where number = $1`, [poNumber]);
    await db.query(`delete from sales_orders where number = $1`, [soNumber]);
    await db.query(`delete from customers where code = $1`, [code]);
    await db.query(`delete from products where sku = $1`, [sku]);
  });
});

test("finance sees sales net of returns, purchases and the top lists", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto(`/laporan?dari=${MONTH}&sampai=${MONTH}`);
  await expect(page.getByTestId("report-period")).toHaveText("Maret 2031");
  await expect(page.getByTestId("report-month")).toHaveCount(1);
  await expect(page.getByTestId("total-sales")).toHaveText(/Rp\s?900\.000/);
  await expect(page.getByTestId("total-purchases")).toHaveText(/Rp\s?500\.000/);
  await expect(page.getByTestId("top-product").first()).toContainText(productName);
  await expect(page.getByTestId("top-product").first()).toContainText(/Rp\s?1\.000\.000/);
  await expect(page.getByTestId("top-customer").first()).toContainText(customerName);
  await expect(page.getByTestId("top-customer").first()).toContainText(/Rp\s?900\.000/);
  await expect(page.getByTestId("top-sales").first()).toContainText(USERS.sales.name);
});

test("reversed months are swapped, and sales staff have no access", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/laporan?dari=2031-04&sampai=2031-02`);
  await expect(page.getByTestId("report-period")).toHaveText("Februari 2031 – April 2031");
  await expect(page.getByTestId("report-month")).toHaveCount(3);
  await page.context().clearCookies();

  await login(page, USERS.sales.email);
  await page.goto("/laporan");
  await expect(page.getByText("Anda tidak memiliki akses", { exact: false })).toBeVisible();
});
