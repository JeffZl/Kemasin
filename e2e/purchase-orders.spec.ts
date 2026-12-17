import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-PO-${stamp}`;
const productName = `Produk PO E2E ${stamp}`;
const supplierName = `Pabrik E2E ${stamp}`;
const supplierLabel = `${supplierName} (E2E-S-${stamp})`;
let productId = "";
let warehouseId = "";
let orderUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const wh = await db.query<{ id: string }>(`select id from warehouses where code = 'GDG-UTM'`);
    warehouseId = wh.rows[0].id;
    // No stock row yet: the first receipt has to create it.
    const p = await db.query<{ id: string }>(
      `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 12000, 8000, now())
       returning id`,
      [sku, productName],
    );
    productId = p.rows[0].id;
    await db.query(
      `insert into suppliers (id, code, name, "paymentTermDays", "updatedAt")
       values (gen_random_uuid(), $1, $2, 30, now())`,
      [`E2E-S-${stamp}`, supplierName],
    );
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    const orders = `(select id from purchase_orders where "supplierId" in (select id from suppliers where name = $1))`;
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(`delete from goods_receipts where "purchaseOrderId" in ${orders}`, [
      supplierName,
    ]);
    await db.query(`delete from purchase_orders where id in ${orders}`, [supplierName]);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from suppliers where name = $1`, [supplierName]);
  });
});

async function fillOrder(page: Page, quantity: string) {
  await page.goto("/pembelian/baru");
  await page.getByLabel("Supplier").selectOption({ label: supplierLabel });
  await page.getByLabel("Gudang tujuan").selectOption({ label: "Gudang Utama (GDG-UTM)" });
  await page.getByLabel("Produk baris 1").selectOption({ label: `${productName} (${sku})` });
  await expect(page.getByLabel("Harga baris 1")).toHaveValue("8000");
  await page.getByLabel("Jumlah baris 1").fill(quantity);
}

/** The status badge, so a table header with the same word doesn't match. */
const badge = (page: Page, text: string) =>
  page.locator(".badge").filter({ hasText: new RegExp(`^${text}$`) });

const productNow = () =>
  withDb(async (db) => {
    const { rows } = await db.query<{ quantity: string | null; price: string }>(
      `select s.quantity::text as quantity, p."purchasePrice"::text as price
       from products p left join stocks s on s."productId" = p.id and s."warehouseId" = $2
       where p.id = $1`,
      [productId, warehouseId],
    );
    return {
      stock: rows[0].quantity === null ? null : Number(rows[0].quantity),
      price: Number(rows[0].price),
    };
  });

test("purchasing creates a draft PO with server-checked totals", async ({ page }) => {
  await login(page, USERS.purchasing.email);
  await page.goto("/pembelian/baru");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page.getByText("Pilih supplier.")).toBeVisible();

  await fillOrder(page, "10");
  await page.getByLabel("Harga baris 1").fill("9000");
  await page.getByLabel("Perkiraan tiba").fill("2020-01-01");
  // 10 × 9.000 + PPN 11%.
  await expect(page.getByTestId("order-totals")).toContainText(/Rp\s?99\.900/);
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page.getByText("Perkiraan tiba tidak boleh sebelum tanggal PO.")).toBeVisible();

  await page.getByLabel("Perkiraan tiba").fill("");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page).toHaveURL(/\/pembelian\/[0-9a-f-]{36}$/);
  orderUrl = page.url();
  await expect(page.getByRole("heading", { name: /PO\/\d{4}\/\d{4}/ })).toBeVisible();
  await expect(badge(page, "Draft")).toBeVisible();
  await expect(page.getByTestId("order-total")).toHaveText(/Rp\s?99\.900/);

  await page.getByRole("button", { name: "Pesan ke supplier" }).click();
  await expect(page.getByText("PO dipesan ke supplier.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ubah" })).toHaveCount(0);
});

test("the warehouse receives in two goes; stock and purchase price follow", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto(orderUrl);
  await expect(page.getByRole("button", { name: "Batalkan PO" })).toHaveCount(0);
  expect((await productNow()).stock).toBeNull();

  await page.getByRole("link", { name: "Terima barang" }).click();
  await expect(page).toHaveURL(/\/terima$/);
  const input = page.getByLabel(`Diterima ${productName}`);
  await expect(input).toHaveValue("10");
  await input.fill("4");
  await page.getByRole("button", { name: "Simpan penerimaan" }).click();

  await expect(page).toHaveURL(orderUrl);
  await expect(badge(page, "Diterima sebagian")).toBeVisible();
  await expect(page.getByTestId("receipt")).toContainText(/GR\/\d{4}\/\d{4}/);
  await expect(page.getByTestId("receipt")).toContainText("+4");
  expect(await productNow()).toEqual({ stock: 4, price: 9000 });

  await page.getByRole("link", { name: "Terima barang" }).click();
  await expect(input).toHaveValue("6");
  await input.fill("7");
  await page.getByRole("button", { name: "Simpan penerimaan" }).click();
  await expect(page.getByText("Melebihi sisa pesanan (sisa 6).")).toBeVisible();
  await input.fill("6");
  await page.getByRole("button", { name: "Simpan penerimaan" }).click();

  await expect(page).toHaveURL(orderUrl);
  await expect(badge(page, "Diterima")).toBeVisible();
  await expect(page.getByTestId("receipt")).toHaveCount(2);
  expect((await productNow()).stock).toBe(10);

  await page.goto(`/stok/pergerakan?produk=${productId}`);
  await expect(page.getByRole("row", { name: /Penerimaan barang/ })).toHaveCount(2);
});

test("purchasing closes the PO; the warehouse cannot create one", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto("/pembelian/baru");
  await expect(page.getByText("Akses ditolak")).toBeVisible();

  await page.context().clearCookies();
  await login(page, USERS.purchasing.email);
  await page.goto(orderUrl);
  await page.getByRole("button", { name: "Selesaikan PO" }).click();
  await expect(page.getByText("PO selesai.")).toBeVisible();
  await expect(badge(page, "Selesai")).toBeVisible();
});

test("a draft PO can be cancelled", async ({ page }) => {
  await login(page, USERS.purchasing.email);
  await fillOrder(page, "3");
  await page.getByRole("button", { name: "Simpan sebagai draft" }).click();
  await expect(page).toHaveURL(/\/pembelian\/[0-9a-f-]{36}$/);

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Batalkan PO" }).click();
  await expect(page.getByText("PO dibatalkan.")).toBeVisible();
  await expect(badge(page, "Dibatalkan")).toBeVisible();
  expect((await productNow()).stock).toBe(10);
});
