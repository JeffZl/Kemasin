import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-${stamp}`;
const name = `Produk Uji E2E ${stamp}`;
const category = `E2E Kategori ${stamp}`;

// Products and categories created here have no stock or transactions, so they can be deleted.
test.afterAll(async () => {
  await withDb(async (db) => {
    await db.query("delete from products where sku like 'E2E-%'");
    await db.query("delete from categories where name like 'E2E Kategori %'");
  });
});

test("owner creates a product and sees the margin while typing", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/baru");
  await page.getByLabel("SKU").fill(sku.toLowerCase());
  await page.getByLabel("Nama produk").fill(name);
  await page.getByLabel("Kategori").selectOption({ label: "Kantong Kresek" });
  await page.getByLabel("Satuan").selectOption({ label: "Pack" });
  await page.getByLabel("Harga beli (Rp)").fill("9000");
  await page.getByLabel("Harga jual (Rp)").fill("8000");

  const preview = page.getByTestId("margin-preview");
  await expect(preview).toContainText("Harga jual di bawah harga beli.");
  await page.getByLabel("Harga jual (Rp)").fill("12000");
  await expect(preview).toContainText("25%"); // margin
  await expect(preview).toContainText("33,3%"); // markup

  await page.getByRole("button", { name: "Simpan produk" }).click();
  await expect(page).toHaveURL(/\/produk\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText(sku, { exact: false }).first()).toBeVisible(); // stored uppercase

  await page.getByRole("link", { name: "Harga" }).click();
  await expect(page.getByText(/Rp\s?12\.000/)).toBeVisible();
  await expect(page.getByText(/Rp\s?9\.000/)).toBeVisible();
});

test("a duplicate SKU is rejected and the form keeps its values", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/baru");
  await page.getByLabel("SKU").fill(sku);
  await page.getByLabel("Nama produk").fill("Duplikat");
  await page.getByLabel("Kategori").selectOption({ label: "Kantong Kresek" });
  await page.getByLabel("Satuan").selectOption({ label: "Pcs" });
  await page.getByLabel("Harga beli (Rp)").fill("100");
  await page.getByLabel("Harga jual (Rp)").fill("200");
  await page.getByRole("button", { name: "Simpan produk" }).click();

  await expect(page.getByText("SKU sudah dipakai produk lain.")).toBeVisible();
  await expect(page.getByLabel("Nama produk")).toHaveValue("Duplikat");
  await expect(page.getByLabel("Harga jual (Rp)")).toHaveValue("200");
});

test("owner edits, finds and deactivates the product", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/produk?q=${sku}`);
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await page.getByRole("link", { name: "Ubah" }).click();
  await page.getByLabel("Harga jual (Rp)").fill("15000");
  await page.getByRole("button", { name: "Simpan perubahan" }).click();
  await expect(page).toHaveURL(/\/produk\/[0-9a-f-]{36}$/);

  await page.goto(`/produk?q=${sku}`);
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row).toContainText(/Rp\s?15\.000/);
  await expect(row).toContainText("40%");

  await row.getByRole("link", { name: new RegExp(name) }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Produk dinonaktifkan.")).toBeVisible();

  await page.goto(`/produk?q=${sku}&status=nonaktif`);
  await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("Nonaktif");
});

test("sales can browse products but not see cost or add products", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto("/produk");
  await expect(page.getByRole("columnheader", { name: "Harga jual" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Harga beli" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Tambah produk" })).toHaveCount(0);

  await page.goto("/produk/baru");
  await expect(page.getByRole("heading", { name: "Akses ditolak" })).toBeVisible();
});

test("owner adds and deletes an empty category", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/produk/kategori");
  await page.getByLabel("Nama", { exact: true }).fill(category);
  await page.getByRole("button", { name: "Tambah" }).click();
  await expect(page.getByText(`Kategori "${category}" ditambahkan.`)).toBeVisible();

  const row = page.getByRole("row", { name: new RegExp(category) });
  await expect(row).toContainText("0");
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: `Hapus kategori ${category}` }).click();
  await expect(page.getByRole("row", { name: new RegExp(category) })).toHaveCount(0);
});
