import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

// A throwaway product and warehouse, so seeded stock is never touched.
const stamp = Date.now();
const sku = `E2E-STK-${stamp}`;
const productName = `Produk Stok E2E ${stamp}`;
const code = `E2E-${String(stamp).slice(-6)}`;
let productId = "";

test.beforeAll(async () => {
  productId = await withDb(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `insert into products (id, sku, name, "categoryId", unit, "minStock", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 10, now())
       returning id`,
      [sku, productName],
    );
    return rows[0].id;
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query(`delete from stock_movements where "productId" = $1`, [productId]);
    await db.query(`delete from stocks where "productId" = $1`, [productId]);
    await db.query(`delete from products where id = $1`, [productId]);
    await db.query(`delete from warehouses where code like 'E2E-%'`);
  });
});

test("gudang adds a warehouse", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto("/stok/gudang");
  await page.getByLabel("Kode").fill(code.toLowerCase());
  await page.getByLabel("Nama gudang").fill(`Gudang Uji ${stamp}`);
  await page.getByRole("button", { name: "Tambah gudang" }).click();
  await expect(page.getByText(`Gudang ${code} ditambahkan.`)).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(code) })).toBeVisible();
});

test("a stock adjustment updates stock and the ledger together", async ({ page }) => {
  await login(page, USERS.gudang.email);
  await page.goto(`/stok/penyesuaian?produk=${productId}`);
  await page.getByLabel("Gudang").selectOption({ label: `Gudang Uji ${stamp} (${code})` });
  await expect(page.getByTestId("adjustment-summary")).toContainText("0 pcs");
  await page.getByLabel("Jumlah hasil hitung").fill("25");
  await expect(page.getByTestId("adjustment-summary")).toContainText("+25");
  await page.getByLabel("Alasan").fill("Stock opname E2E");
  await page.getByRole("button", { name: "Simpan penyesuaian" }).click();
  await expect(
    page.getByText(`Stok ${productName} di ${code} disesuaikan: 0 → 25 (+25).`),
  ).toBeVisible();

  // Counting the same quantity again changes nothing and is refused.
  await page.getByLabel("Jumlah hasil hitung").fill("25");
  await page.getByLabel("Alasan").fill("Hitung ulang");
  await page.getByRole("button", { name: "Simpan penyesuaian" }).click();
  await expect(
    page.getByText("Jumlah sama dengan stok tercatat. Tidak ada yang diubah."),
  ).toBeVisible();

  await page.goto(`/stok?q=${sku}&gudang=${code}`);
  await expect(page.getByRole("row", { name: new RegExp(productName) })).toContainText("25");

  await page.goto(`/stok/pergerakan?produk=${productId}`);
  const row = page.getByRole("row", { name: /Stock opname E2E/ });
  await expect(row).toContainText("+25");
  await expect(row).toContainText(USERS.gudang.name);
});

test("a warehouse with stock cannot be deactivated until it is empty", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/stok/gudang");
  const row = page.getByRole("row", { name: new RegExp(code) });
  page.on("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(row).toContainText("Gudang masih menyimpan stok 1 produk.");

  await page.goto(`/stok/penyesuaian?produk=${productId}`);
  await page.getByLabel("Gudang").selectOption({ label: `Gudang Uji ${stamp} (${code})` });
  await page.getByLabel("Jumlah hasil hitung").fill("0");
  await page.getByLabel("Alasan").fill("Kosongkan gudang uji");
  await page.getByRole("button", { name: "Simpan penyesuaian" }).click();
  await expect(page.getByText(/disesuaikan: 25 → 0 \(-25\)/)).toBeVisible();

  await page.goto("/stok/gudang");
  await page
    .getByRole("row", { name: new RegExp(code) })
    .getByRole("button", { name: "Nonaktifkan" })
    .click();
  await expect(
    page.getByRole("row", { name: new RegExp(code) }).getByRole("button", { name: "Aktifkan" }),
  ).toBeVisible();
});

test("sales can see stock but not adjust it", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/stok");
  await expect(page.getByRole("columnheader", { name: "GDG-UTM" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Penyesuaian stok" })).toHaveCount(0);
  await page.goto("/stok/penyesuaian");
  await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
});
