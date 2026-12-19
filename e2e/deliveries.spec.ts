import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-SJ-${stamp}`;
const productName = `Produk Kirim E2E ${stamp}`;
const code = `E2E-D-${stamp}`;
const customerName = `Toko Kirim E2E ${stamp}`;
const address = `Jl. Uji Kirim ${stamp}, Surabaya`;
const soNumber = `SO-E2E-${stamp}`;
const plate = `Z ${String(stamp).slice(-4)} QA`;
let productId = "";
let orderId = "";
let firstNoteUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const wh = await db.query<{ id: string }>(`select id from warehouses where code = 'GDG-UTM'`);
    const warehouseId = wh.rows[0].id;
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
    const c = await db.query<{ id: string }>(
      `insert into customers (id, code, name, "segmentId", address, "creditLimit", "paymentTermDays", "updatedAt")
       values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), $3, 0, 14, now()) returning id`,
      [code, customerName, address],
    );
    const so = await db.query<{ id: string }>(
      `insert into sales_orders (id, number, "customerId", "warehouseId", status, "orderDate", "includeTax", "taxRate",
         subtotal, "taxAmount", total, "createdById", "updatedAt")
       values (gen_random_uuid(), $1, $2, $3, 'confirmed', current_date - 1, false, 0, 100000, 0, 100000,
         (select id from profiles where email = $4), now())
       returning id`,
      [soNumber, c.rows[0].id, warehouseId, USERS.owner.email],
    );
    orderId = so.rows[0].id;
    await db.query(
      `insert into sales_order_items (id, "salesOrderId", "productId", quantity, "unitPrice", "lineTotal")
       values (gen_random_uuid(), $1, $2, 10, 10000, 100000)`,
      [orderId, productId],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from deliveries where "salesOrderId" = $1`, [orderId]);
    await db.query(`delete from invoices where "salesOrderId" = $1`, [orderId]);
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(`delete from sales_orders where id = $1`, [orderId]);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from customers where code = $1`, [code]);
    await db.query(`delete from vehicles where "plateNumber" = $1`, [plate]);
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

test("gudang adds a vehicle and prepares a delivery note", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto("/pengiriman/kendaraan");
  await page.getByLabel("Nomor polisi").fill(plate.toLowerCase());
  await page.getByLabel("Nama / jenis").fill("Truk E2E");
  await page.getByRole("button", { name: "Tambah kendaraan" }).click();
  await expect(page.getByTestId("vehicle-row").filter({ hasText: plate })).toBeVisible();

  await page.goto("/pengiriman/baru");
  await page.getByRole("button", { name: "Buat surat jalan" }).click();
  await expect(page.getByText("Pilih sales order.")).toBeVisible();

  await page.getByLabel("Sales order").selectOption({ label: `${soNumber} · ${customerName}` });
  await expect(page.getByLabel("Alamat pengiriman")).toHaveValue(address);
  await page.getByRole("button", { name: "Buat surat jalan" }).click();
  await expect(page).toHaveURL(/\/pengiriman\/[0-9a-f-]{36}$/);
  firstNoteUrl = page.url();
  await expect(badge(page, "Menunggu berangkat")).toBeVisible();
  await expect(page.getByText("Pilih driver dan kendaraan dulu")).toBeVisible();

  await page.getByRole("link", { name: "Ubah", exact: true }).click();
  await page.getByLabel("Driver").selectOption({ label: USERS.driver.name });
  await page.getByLabel("Kendaraan").selectOption({ label: `${plate} · Truk E2E` });
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page).toHaveURL(firstNoteUrl);
  await expect(page.getByRole("button", { name: "Berangkat" })).toBeVisible();
});

test("only the assigned driver sees the note; the trip fails", async ({ page }) => {
  await login(page, "driver2@sjp.test");
  await page.goto(firstNoteUrl);
  await expect(page.getByText("Halaman tidak ditemukan")).toBeVisible();
  await page.context().clearCookies();

  await login(page, USERS.driver.email);
  await page.goto(`/pengiriman?q=${soNumber}`);
  await expect(page.getByTestId("delivery-row")).toHaveCount(1);
  await page.goto(firstNoteUrl);
  await expect(page.getByRole("link", { name: "Ubah", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Batalkan surat jalan" })).toHaveCount(0);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Berangkat" }).click();
  await expect(badge(page, "Dalam perjalanan")).toBeVisible();
  expect(await stockLeft()).toBe(40);

  await page.getByRole("button", { name: "Gagal kirim" }).click();
  await page.getByRole("button", { name: "Simpan gagal kirim" }).click();
  await expect(page.getByText("Tulis alasan gagal kirim")).toBeVisible();
  await page.getByLabel("Alasan gagal kirim").fill("Toko tutup saat diantar");
  await page.getByRole("button", { name: "Simpan gagal kirim" }).click();
  await expect(badge(page, "Gagal kirim")).toBeVisible();
  await expect(page.getByText("Toko tutup saat diantar", { exact: false })).toBeVisible();
});

test("a new note resends the goods without taking stock twice", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/penjualan/${orderId}`);
  await expect(page.getByTestId("delivery")).toHaveCount(1);
  await page.getByRole("link", { name: "Buat surat jalan ulang" }).click();
  await expect(page.getByLabel("Sales order")).toHaveValue(orderId);
  await page.getByLabel("Driver").selectOption({ label: USERS.driver.name });
  await page.getByLabel("Kendaraan").selectOption({ label: `${plate} · Truk E2E` });
  await page.getByRole("button", { name: "Buat surat jalan" }).click();
  await expect(page).toHaveURL(/\/pengiriman\/[0-9a-f-]{36}$/);
  const noteUrl = page.url();
  await expect(page.getByText("sudah keluar dari gudang", { exact: false })).toBeVisible();

  // While the note is open, the SO moves only through it.
  await page.goto(`/penjualan/${orderId}`);
  await expect(page.getByText("Barang dikirim lewat surat jalan", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Selesaikan SO" })).toHaveCount(0);

  await page.goto(noteUrl);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Berangkat" }).click();
  await expect(badge(page, "Dalam perjalanan")).toBeVisible();
  expect(await stockLeft()).toBe(40);

  await page.getByRole("button", { name: "Tandai terkirim" }).click();
  await expect(page.getByText("Isi nama penerima barang.")).toBeVisible();
  await page.getByLabel("Nama penerima").fill("Pak Budi");
  await page.getByRole("button", { name: "Tandai terkirim" }).click();
  await expect(badge(page, "Terkirim")).toBeVisible();
  await expect(page.getByTestId("recipient")).toHaveText("oleh Pak Budi");

  await page.goto(`/penjualan/${orderId}`);
  await expect(badge(page, "Selesai")).toBeVisible();
  await expect(page.getByTestId("delivery")).toHaveCount(2);
  await expect(page.getByTestId("invoice")).toHaveCount(1);
});
