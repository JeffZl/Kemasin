import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-PRE-${stamp}`;
const productName = `Produk Preorder E2E ${stamp}`;
const code = `E2E-PRE-${stamp}`;
const customerName = `Toko Preorder E2E ${stamp}`;
let productId = "";
let preorderUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const p = await db.query<{ id: string }>(
      `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 10000, 8000, now())
       returning id`,
      [sku, productName],
    );
    productId = p.rows[0].id;
    // Nothing in stock yet: that's why it is a preorder.
    await db.query(
      `insert into stocks (id, "productId", "warehouseId", quantity, "updatedAt")
       values (gen_random_uuid(), $1, (select id from warehouses where code = 'GDG-UTM'), 0, now())`,
      [productId],
    );
    await db.query(
      `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
       values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now())`,
      [code, customerName],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    const customer = `(select id from customers where code = $1)`;
    await db.query(`delete from pre_orders where "customerId" in ${customer}`, [code]);
    await db.query(`delete from payments where "customerId" in ${customer}`, [code]);
    await db.query(
      `delete from deliveries where "salesOrderId" in (select id from sales_orders where "customerId" in ${customer})`,
      [code],
    );
    await db.query(`delete from invoices where "customerId" in ${customer}`, [code]);
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(`delete from sales_orders where "customerId" in ${customer}`, [code]);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from customers where code = $1`, [code]);
  });
});

const badge = (page: Page, text: string) =>
  page.locator(".badge").filter({ hasText: new RegExp(`^${text}$`) });

async function setStock(quantity: number) {
  await withDb((db) =>
    db.query(`update stocks set quantity = $2 where "productId" = $1`, [productId, quantity]),
  );
}
async function reserved() {
  return withDb(async (db) => {
    const r = await db.query<{ reserved: string }>(
      `select reserved from stocks where "productId" = $1`,
      [productId],
    );
    return Number(r.rows[0].reserved);
  });
}

test("sales creates a preorder with a down payment", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/preorder/baru");
  await page.getByLabel("Customer").selectOption({ label: `${customerName} (${code})` });
  await page.getByLabel("Gudang").selectOption({ label: "Gudang Utama (GDG-UTM)" });
  await page.getByLabel("Produk baris 1").selectOption({ label: `${productName} (${sku})` });
  await page.getByLabel("Jumlah baris 1").fill("10");
  await page.getByRole("checkbox").uncheck();
  await page.getByLabel("DP (Rp)").fill("200000");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page.getByText("DP tidak boleh melebihi total preorder.")).toBeVisible();

  await page.getByLabel("DP (Rp)").fill("30000");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page).toHaveURL(/\/preorder\/[0-9a-f-]{36}$/);
  preorderUrl = page.url();
  await expect(badge(page, "Draft")).toBeVisible();
  await expect(page.getByTestId("preorder-total")).toHaveText(/Rp\s?100\.000/);
  await expect(page.getByTestId("down-payment")).toHaveText(/Rp\s?30\.000/);
});

test("confirming records the DP; stock is allocated as it arrives", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto(preorderUrl);
  await page.getByRole("button", { name: "Konfirmasi preorder" }).click();
  await expect(page.getByText("Pilih metode pembayaran DP.")).toBeVisible();
  await page.getByLabel("Metode DP").selectOption({ label: "Transfer" });
  await page.getByRole("button", { name: "Konfirmasi preorder" }).click();
  await expect(badge(page, "Dikonfirmasi")).toBeVisible();
  await expect(page.getByText(/PAY\/\d{4}\/\d{4}/).first()).toBeVisible();

  await page.getByRole("button", { name: "Alokasikan stok" }).click();
  await expect(page.getByText("Belum ada stok bebas di gudang")).toBeVisible();

  await setStock(6);
  await page.reload();
  await page.getByRole("button", { name: "Alokasikan stok" }).click();
  await expect(page.getByText("Sebagian stok dialokasikan.", { exact: false })).toBeVisible();
  expect(await reserved()).toBe(6);

  await setStock(20);
  await page.reload();
  await page.getByRole("button", { name: "Alokasikan stok" }).click();
  await expect(badge(page, "Stok teralokasi")).toBeVisible();
  expect(await reserved()).toBe(10);
});

test("converting makes a confirmed SO whose invoice the DP pays", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(preorderUrl);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Jadikan SO" }).click();
  await expect(page).toHaveURL(/\/penjualan\/[0-9a-f-]{36}$/);
  await expect(badge(page, "Dikonfirmasi")).toBeVisible();
  await expect(page.getByText("Dari preorder", { exact: false })).toBeVisible();
  expect(await reserved()).toBe(0);

  await page.getByRole("button", { name: "Kirim barang" }).click();
  await expect(badge(page, "Dikirim")).toBeVisible();
  await page.getByRole("button", { name: "Selesaikan SO" }).click();
  await expect(badge(page, "Selesai")).toBeVisible();
  await page.getByTestId("invoice").getByRole("link").click();
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?70\.000/);
  await expect(badge(page, "Dibayar sebagian")).toBeVisible();

  await page.goto(preorderUrl);
  await expect(badge(page, "Jadi SO")).toBeVisible();
  await expect(page.getByTestId("converted-order")).toHaveText(/SO\/\d{4}\/\d{4}/);
});
