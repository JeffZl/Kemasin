import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-SO-${stamp}`;
const productName = `Produk SO E2E ${stamp}`;
const cashCustomer = `Toko Tunai E2E ${stamp}`;
const tightCustomer = `Toko Limit E2E ${stamp}`;
const cashLabel = `${cashCustomer} (E2E-A-${stamp})`;
const tightLabel = `${tightCustomer} (E2E-B-${stamp})`;
let productId = "";
let warehouseId = "";
let orderUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const wh = await db.query<{ id: string }>(`select id from warehouses where code = 'GDG-UTM'`);
    warehouseId = wh.rows[0].id;
    const p = await db.query<{ id: string }>(
      `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 10000, 8000, now())
       returning id`,
      [sku, productName],
    );
    productId = p.rows[0].id;
    await db.query(
      `insert into stocks (id, "productId", "warehouseId", quantity, "updatedAt") values (gen_random_uuid(), $1, $2, 50, now())`,
      [productId, warehouseId],
    );
    await db.query(
      `insert into stock_movements (id, "productId", "warehouseId", type, "quantityChange", "balanceAfter", "referenceType", note)
       values (gen_random_uuid(), $1, $2, 'adjustment', 50, 50, 'adjustment', 'Stok awal E2E')`,
      [productId, warehouseId],
    );
    for (const [code, name, limit, term] of [
      [`E2E-A-${stamp}`, cashCustomer, 0, 14],
      [`E2E-B-${stamp}`, tightCustomer, 1000, 30],
    ] as const) {
      await db.query(
        `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
         values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), $3, $4, now())`,
        [code, name, limit, term],
      );
    }
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    const customers = `(select id from customers where name like '% E2E ${stamp}')`;
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(`delete from invoices where "customerId" in ${customers}`);
    await db.query(`delete from sales_orders where "customerId" in ${customers}`);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from customers where name like '% E2E ${stamp}'`);
  });
});

async function fillOrder(page: Page, customerLabel: string, quantity: string) {
  await page.goto("/penjualan/baru");
  await page.getByLabel("Customer").selectOption({ label: customerLabel });
  await page.getByLabel("Gudang").selectOption({ label: "Gudang Utama (GDG-UTM)" });
  await page.getByLabel("Produk baris 1").selectOption({ label: `${productName} (${sku})` });
  await expect(page.getByLabel("Harga baris 1")).toHaveValue("10000");
  await page.getByLabel("Jumlah baris 1").fill(quantity);
}

const stockNow = () =>
  withDb(async (db) => {
    const { rows } = await db.query<{ quantity: string }>(
      `select quantity::text from stocks where "productId" = $1 and "warehouseId" = $2`,
      [productId, warehouseId],
    );
    return Number(rows[0].quantity);
  });

test("sales creates a draft SO with server-checked totals", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/penjualan/baru");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page.getByText("Pilih customer.")).toBeVisible();

  await fillOrder(page, cashLabel, "4");
  await expect(page.getByText("Tersedia 50 pcs")).toBeVisible();
  // 4 × 10.000 + PPN 11%.
  await expect(page.getByTestId("order-totals")).toContainText(/Rp\s?44\.400/);
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();

  await expect(page).toHaveURL(/\/penjualan\/[0-9a-f-]{36}$/);
  orderUrl = page.url();
  await expect(page.getByRole("heading", { name: /SO\/\d{4}\/\d{4}/ })).toBeVisible();
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByTestId("order-total")).toHaveText(/Rp\s?44\.400/);
});

test("confirm, ship and complete: stock leaves once and an invoice is made", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Konfirmasi SO" }).click();
  await expect(page.getByText("SO dikonfirmasi.")).toBeVisible();

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Kirim barang" }).click();
  await expect(page.getByText("SO dikirim. Stok sudah dikurangi.")).toBeVisible();
  expect(await stockNow()).toBe(46);

  await page.getByRole("button", { name: "Selesaikan SO" }).click();
  await expect(page.getByText("SO selesai. Invoice sudah dibuat.")).toBeVisible();
  await expect(page.getByTestId("invoice")).toContainText(/INV\/\d{4}\/\d{4}/);
  await expect(page.getByTestId("invoice")).toContainText("Belum dibayar");

  await page.goto(`/stok/pergerakan?produk=${productId}`);
  await expect(page.getByRole("row", { name: /Penjualan/ })).toContainText("-4");
});

test("over the credit limit: sales is blocked, owner confirms with a reason", async ({ page }) => {
  await login(page, USERS.sales.email);
  await fillOrder(page, tightLabel, "1");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page).toHaveURL(/\/penjualan\/[0-9a-f-]{36}$/);
  const url = page.url();
  await expect(page.getByText(/melebihi limit kredit customer/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Konfirmasi SO" })).toHaveCount(0);

  await page.context().clearCookies();
  await login(page, USERS.owner.email);
  await page.goto(url);
  await page.getByRole("button", { name: "Konfirmasi SO" }).click();
  await expect(page.getByText(/Tulis alasan persetujuan/)).toBeVisible();
  await page.getByLabel("Alasan persetujuan").fill("Pelanggan lama, bayar tepat waktu");
  await page.getByRole("button", { name: "Konfirmasi SO" }).click();
  await expect(page.getByText("SO dikonfirmasi.")).toBeVisible();
  await expect(page.getByText(/disetujui Hendra Wijaya: Pelanggan lama/)).toBeVisible();
});

test("shipping more than the stock is refused, and the SO can be cancelled", async ({ page }) => {
  await login(page, USERS.owner.email);
  await fillOrder(page, cashLabel, "100");
  await expect(page.getByText("Tersedia 46 pcs")).toBeVisible();
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page).toHaveURL(/\/penjualan\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Konfirmasi SO" }).click();
  await expect(page.getByText("Stok belum cukup:")).toBeVisible();

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Kirim barang" }).click();
  await expect(page.getByText(/Stok tidak cukup: Produk SO E2E/)).toBeVisible();
  expect(await stockNow()).toBe(46);

  await page.getByRole("button", { name: "Batalkan SO" }).click();
  await expect(page.getByText("SO dibatalkan.", { exact: true })).toBeVisible();
});
