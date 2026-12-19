import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = String(Date.now()).slice(-6);
const unit = `E2E Liter ${stamp}`;
const segment = `E2E Reseller ${stamp}`;
const field = `E2E Warna ${stamp}`;
const sku = `E2E-MD-${stamp}`;
const productName = `Produk Kolom E2E ${stamp}`;

// Everything made here is unused by transactions, so it can be deleted.
test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query("delete from products where sku like 'E2E-MD-%'");
    await db.query("delete from product_fields where name like 'E2E %'");
    await db.query("delete from units where name like 'E2E %'");
    await db.query("delete from customer_segments where name like 'E2E %'");
  });
});

test("owner adds a unit, uses it on a product and can't delete it while used", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/satuan");
  await page.getByLabel("Nama", { exact: true }).fill(unit);
  await page.getByLabel("Boleh pecahan (mis. 2,5)").check();
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByText(`Satuan "${unit}" ditambahkan.`)).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(unit) })).toBeVisible();
});

test("owner adds a choice field and fills it on a new product", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/kolom");
  await page.getByLabel("Nama kolom").fill(field);
  await page.getByLabel("Jenis isian").selectOption({ label: "Pilihan" });

  // A choice field needs at least two options.
  await page.getByLabel("Pilihan", { exact: true }).fill("Merah");
  await page.getByRole("button", { name: "Tambah kolom" }).click();
  await expect(page.getByText("Isi minimal 2 pilihan.")).toBeVisible();

  await page.getByLabel("Pilihan", { exact: true }).fill("Merah\nBiru");
  await page.getByLabel("Wajib diisi").check();
  await page.getByRole("button", { name: "Tambah kolom" }).click();
  await expect(page.getByText(`Kolom "${field}" ditambahkan.`)).toBeVisible();

  await page.goto("/produk/baru");
  await page.getByLabel("SKU").fill(sku);
  await page.getByLabel("Nama produk").fill(productName);
  await page.getByLabel("Kategori").selectOption({ label: "Kantong Kresek" });
  await page.getByLabel("Satuan").selectOption({ label: unit });
  await page.getByLabel("Harga beli (Rp)").fill("1000");
  await page.getByLabel("Harga jual (Rp)").fill("1500");

  // The field is required, so saving without it fails and keeps the form.
  await page.getByRole("button", { name: "Simpan produk" }).click();
  await expect(page.getByText(`${field} wajib diisi.`)).toBeVisible();

  await page.getByLabel(field).selectOption("Biru");
  await page.getByRole("button", { name: "Simpan produk" }).click();
  await expect(page).toHaveURL(/\/produk\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Biru", { exact: true })).toBeVisible();
});

test("the product list filters by the choice field", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/produk?q=${sku}`);
  await page.getByLabel(`Filter ${field.toLowerCase()}`).selectOption("Biru");
  await expect(page.getByRole("link", { name: new RegExp(productName) })).toBeVisible();
  await page.getByLabel(`Filter ${field.toLowerCase()}`).selectOption("Merah");
  await expect(page.getByRole("link", { name: new RegExp(productName) })).toHaveCount(0);
});

test("a used field and unit can only be deactivated", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/kolom");
  const fieldRow = page.getByRole("row", { name: new RegExp(field) });
  await expect(fieldRow.getByRole("button", { name: `Hapus kolom ${field}` })).toHaveCount(0);
  await fieldRow.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Kolom dinonaktifkan.")).toBeVisible();

  await page.goto("/produk/satuan");
  const unitRow = page.getByRole("row", { name: new RegExp(unit) });
  await expect(unitRow.getByRole("button", { name: `Hapus satuan ${unit}` })).toHaveCount(0);
});

test("owner adds a segment, which becomes a customer list tab, then deletes it", async ({
  page,
}) => {
  await login(page, USERS.owner.email);
  await page.goto("/customer/segmen");
  await page.getByLabel("Nama", { exact: true }).fill(segment);
  await page.getByLabel("Warna label").selectOption({ label: "Hijau" });
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByText(`Segmen "${segment}" ditambahkan.`)).toBeVisible();

  await page.goto("/customer");
  await page.getByRole("link", { name: segment }).click();
  await expect(page).toHaveURL(/segmen=[0-9a-f-]{36}/);

  await page.goto("/customer/segmen");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: `Hapus segmen ${segment}` }).click();
  await expect(page.getByRole("row", { name: new RegExp(segment) })).toHaveCount(0);
});

test("sales sees segments but can't change product fields", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/produk/kolom");
  await expect(page.getByRole("button", { name: "Tambah kolom" })).toHaveCount(0);
  await page.goto("/customer/segmen");
  await expect(page.getByRole("heading", { name: "Segmen customer" })).toBeVisible();
});
