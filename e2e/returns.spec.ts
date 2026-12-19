import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-RET-${stamp}`;
const productName = `Produk Retur E2E ${stamp}`;
const code = `E2E-RET-${stamp}`;
const customerName = `Toko Retur E2E ${stamp}`;
const supplierName = `Pabrik Retur E2E ${stamp}`;
const soNumber = `SO-E2E-R-${stamp}`;
const poNumber = `PO-E2E-R-${stamp}`;
let productId = "";
let invoiceId = "";
let returnUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const wh = (await db.query<{ id: string }>(`select id from warehouses where code = 'GDG-UTM'`))
      .rows[0].id;
    const owner = `(select id from profiles where email = '${USERS.owner.email}')`;
    productId = (
      await db.query<{ id: string }>(
        `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
         values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 10000, 8000, now())
         returning id`,
        [sku, productName],
      )
    ).rows[0].id;
    await db.query(
      `insert into stocks (id, "productId", "warehouseId", quantity, "updatedAt") values (gen_random_uuid(), $1, $2, 50, now())`,
      [productId, wh],
    );
    const customerId = (
      await db.query<{ id: string }>(
        `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
         values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now()) returning id`,
        [code, customerName],
      )
    ).rows[0].id;
    // A finished order of 10 pcs at Rp 10.000, invoiced and not yet paid.
    const soId = (
      await db.query<{ id: string }>(
        `insert into sales_orders (id, number, "customerId", "warehouseId", status, "orderDate", "includeTax", "taxRate",
           subtotal, "taxAmount", total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, $3, 'completed', current_date - 3, false, 0, 100000, 0, 100000, ${owner}, now())
         returning id`,
        [soNumber, customerId, wh],
      )
    ).rows[0].id;
    await db.query(
      `insert into sales_order_items (id, "salesOrderId", "productId", quantity, "unitPrice", "lineTotal")
       values (gen_random_uuid(), $1, $2, 10, 10000, 100000)`,
      [soId, productId],
    );
    invoiceId = (
      await db.query<{ id: string }>(
        `insert into invoices (id, number, "salesOrderId", "customerId", "issueDate", "dueDate", subtotal, "taxAmount",
           total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, $3, current_date - 2, current_date + 12, 100000, 0, 100000, ${owner}, now())
         returning id`,
        [`INV-E2E-R-${stamp}`, soId, customerId],
      )
    ).rows[0].id;
    // A received purchase of 20 pcs at Rp 8.000.
    const supplierId = (
      await db.query<{ id: string }>(
        `insert into suppliers (id, code, name, "paymentTermDays", "updatedAt")
         values (gen_random_uuid(), $1, $2, 30, now()) returning id`,
        [`E2E-RS-${stamp}`, supplierName],
      )
    ).rows[0].id;
    const poId = (
      await db.query<{ id: string }>(
        `insert into purchase_orders (id, number, "supplierId", "warehouseId", status, "orderDate", "includeTax", "taxRate",
           subtotal, "taxAmount", total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, $3, 'received', current_date - 5, false, 0, 160000, 0, 160000, ${owner}, now())
         returning id`,
        [poNumber, supplierId, wh],
      )
    ).rows[0].id;
    await db.query(
      `insert into purchase_order_items (id, "purchaseOrderId", "productId", quantity, "receivedQuantity", "unitPrice", "lineTotal")
       values (gen_random_uuid(), $1, $2, 20, 20, 8000, 160000)`,
      [poId, productId],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(
      `delete from returns where id in (select "returnId" from return_items where "productId" = $1)`,
      [productId],
    );
    await db.query(`delete from invoices where id = $1`, [invoiceId]);
    await db.query(`delete from sales_orders where number = $1`, [soNumber]);
    await db.query(`delete from purchase_orders where number = $1`, [poNumber]);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from customers where code = $1`, [code]);
    await db.query(`delete from suppliers where name = $1`, [supplierName]);
  });
});

const badge = (page: Page, text: string) =>
  page.locator(".badge").filter({ hasText: new RegExp(`^${text}$`) });

async function stockLeft() {
  return withDb(async (db) => {
    const r = await db.query<{ quantity: string }>(
      `select quantity from stocks where "productId" = $1`,
      [productId],
    );
    return Number(r.rows[0].quantity);
  });
}

async function pickSource(page: Page, number: string) {
  const option = page.locator("#source option").filter({ hasText: number });
  await page.locator("#source").selectOption({ value: (await option.getAttribute("value"))! });
  await page.getByRole("button", { name: "Tampilkan barang" }).click();
}

test("sales records a customer return but cannot process it", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/retur/baru");
  await expect(page.getByRole("link", { name: "Retur ke supplier" })).toHaveCount(0);
  await pickSource(page, soNumber);
  const qty = page.getByLabel(`Jumlah retur ${productName}`);
  await qty.fill("11");
  await page.getByLabel("Alasan retur").fill("Barang sobek");
  await page.getByRole("button", { name: "Simpan retur" }).click();
  await expect(
    page.getByText("melebihi jumlah yang bisa diretur (sisa 10)", { exact: false }),
  ).toBeVisible();

  await qty.fill("3");
  await page.getByRole("button", { name: "Simpan retur" }).click();
  await expect(page).toHaveURL(/\/retur\/[0-9a-f-]{36}$/);
  returnUrl = page.url();
  await expect(page.getByRole("heading", { name: /RC\/\d{4}\/\d{4}/ })).toBeVisible();
  await expect(badge(page, "Menunggu proses")).toBeVisible();
  await expect(page.getByTestId("return-total")).toHaveText(/Rp\s?30\.000/);
  await expect(page.getByRole("button", { name: "Proses retur" })).toHaveCount(0);
});

test("gudang processes it: stock back in, invoice lowered", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto(returnUrl);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Proses retur" }).click();
  await expect(badge(page, "Selesai")).toBeVisible();
  await expect(page.getByTestId("return-notes")).toContainText(/dikreditkan ke .* Rp\s?30\.000/);
  expect(await stockLeft()).toBe(53);
  const total = await withDb(async (db) =>
    Number((await db.query(`select total from invoices where id = $1`, [invoiceId])).rows[0].total),
  );
  expect(total).toBe(70000);
});

test("gudang returns goods to the supplier", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto("/retur/baru?jenis=supplier");
  await pickSource(page, poNumber);
  await page.getByLabel(`Jumlah retur ${productName}`).fill("2");
  await page.getByLabel("Alasan retur").fill("Cacat produksi");
  await page.getByRole("button", { name: "Simpan retur" }).click();
  await expect(page.getByRole("heading", { name: /RS\/\d{4}\/\d{4}/ })).toBeVisible();
  await expect(page.getByTestId("return-total")).toHaveText(/Rp\s?16\.000/);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Proses retur" }).click();
  await expect(badge(page, "Selesai")).toBeVisible();
  expect(await stockLeft()).toBe(51);
});
