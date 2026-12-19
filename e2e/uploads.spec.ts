import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const sku = `E2E-UP-${stamp}`;
const productName = `Produk Foto E2E ${stamp}`;
const code = `E2E-UP-${stamp}`;
const paymentNumber = `PAY-E2E-UP-${stamp}`;
let productId = "";
let paymentId = "";

// A 1×1 PNG and a minimal PDF; uploads are checked by their first bytes.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

function storage() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false },
    },
  ).storage;
}

test.beforeAll(async () => {
  await withDb(async (db) => {
    const owner = `(select id from profiles where email = '${USERS.owner.email}')`;
    productId = (
      await db.query<{ id: string }>(
        `insert into products (id, sku, name, "categoryId", unit, "sellingPrice", "purchasePrice", "updatedAt")
         values (gen_random_uuid(), $1, $2, (select id from categories order by name limit 1), 'pcs', 1000, 500, now())
         returning id`,
        [sku, productName],
      )
    ).rows[0].id;
    const customerId = (
      await db.query<{ id: string }>(
        `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
         values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now()) returning id`,
        [code, `Toko Bukti E2E ${stamp}`],
      )
    ).rows[0].id;
    paymentId = (
      await db.query<{ id: string }>(
        `insert into payments (id, number, "customerId", "paymentDate", amount, method, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, current_date, 50000, 'transfer', ${owner}, now()) returning id`,
        [paymentNumber, customerId],
      )
    ).rows[0].id;
  });
});

test.afterAll(async () => {
  // Files left behind by a failed run are removed with their rows.
  const paths = await withDb(async (db) => {
    const p = await db.query<{ path: string | null }>(
      `select "photoPath" as path from products where sku = $1`,
      [sku],
    );
    const q = await db.query<{ path: string | null }>(
      `select "proofPath" as path from payments where number = $1`,
      [paymentNumber],
    );
    await db.query(`delete from payments where number = $1`, [paymentNumber]);
    await db.query(`delete from customers where code = $1`, [code]);
    await db.query(`delete from products where sku = $1`, [sku]);
    return { photo: p.rows[0]?.path, proof: q.rows[0]?.path };
  });
  if (paths.photo) await storage().from("product-photos").remove([paths.photo]);
  if (paths.proof) await storage().from("payment-proofs").remove([paths.proof]);
});

const dbPath = (sql: string, id: string) =>
  withDb(async (db) => (await db.query<{ path: string | null }>(sql, [id])).rows[0].path);

test("owner uploads, shows and removes a product photo", async ({ page, request }) => {
  await login(page, USERS.owner.email);
  await page.goto(`/produk/${productId}`);
  await expect(page.getByText("Belum ada foto")).toBeVisible();
  await page.locator('input[name="photo"]').setInputFiles({
    name: "foto.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(page.getByTestId("chosen-file")).toBeVisible();
  await page.getByRole("button", { name: "Simpan foto" }).click();
  await expect(page.getByTestId("product-photo")).toBeVisible();

  const path = await dbPath(`select "photoPath" as path from products where id = $1`, productId);
  expect(path).toMatch(new RegExp(`^products/${productId}/[0-9a-f-]+\\.(png|webp)$`));
  const publicUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/product-photos/${path}`;
  expect((await request.get(publicUrl)).status()).toBe(200);

  await page.getByRole("button", { name: "Hapus foto" }).click();
  await expect(page.getByText("Belum ada foto")).toBeVisible();
  expect(
    await dbPath(`select "photoPath" as path from products where id = $1`, productId),
  ).toBeNull();
  expect((await request.get(publicUrl)).ok()).toBe(false);
});

test("finance attaches a proof, opens it through a signed link, replaces and removes it", async ({
  page,
}) => {
  await login(page, USERS.finance.email);
  await page.goto(`/pembayaran/${paymentId}`);
  await expect(page.getByText("Belum ada bukti.")).toBeVisible();

  // A text file named .pdf is refused by the server's byte check.
  await page.locator('input[name="proof"]').setInputFiles({
    name: "palsu.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("bukan pdf"),
  });
  await page.getByRole("button", { name: "Simpan bukti" }).click();
  await expect(
    page.getByText("Format bukti pembayaran harus JPG, PNG, WebP, atau PDF."),
  ).toBeVisible();

  await page.locator('input[name="proof"]').setInputFiles({
    name: "bukti.pdf",
    mimeType: "application/pdf",
    buffer: PDF,
  });
  await page.getByRole("button", { name: "Simpan bukti" }).click();
  await expect(page.getByTestId("proof-link")).toContainText("Bukti (PDF)");
  const pdfPath = await dbPath(`select "proofPath" as path from payments where id = $1`, paymentId);
  expect(pdfPath).toMatch(/^payments\/[0-9a-f-]+\.pdf$/);

  // The route checks access, then redirects to a short-lived signed URL.
  const redirect = await page.request.get(`/pembayaran/${paymentId}/bukti`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers().location).toContain("/storage/v1/object/sign/payment-proofs/");
  const file = await page.request.get(redirect.headers().location);
  expect(file.status()).toBe(200);
  expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await page.locator('input[name="proof"]').setInputFiles({
    name: "bukti.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await page.getByRole("button", { name: "Ganti bukti" }).click();
  await expect(page.getByRole("img", { name: "Bukti pembayaran" })).toBeVisible();
  // The replaced PDF is deleted from storage.
  const { data } = await storage()
    .from("payment-proofs")
    .list("payments", {
      search: pdfPath!.split("/")[1],
    });
  expect(data ?? []).toHaveLength(0);

  await page.goto("/pembayaran?q=" + encodeURIComponent(paymentNumber));
  await expect(page.getByTestId("has-proof")).toHaveCount(1);
  await page.goto(`/pembayaran/${paymentId}`);
  await page.getByRole("button", { name: "Hapus bukti" }).click();
  await expect(page.getByText("Belum ada bukti.")).toBeVisible();
});

test("roles without permission get no upload and no proof", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto(`/produk/${productId}`);
  await expect(page.getByText("Belum ada foto")).toBeVisible();
  await expect(page.locator('input[name="photo"]')).toHaveCount(0);
  const proof = await page.request.get(`/pembayaran/${paymentId}/bukti`, { maxRedirects: 0 });
  expect(proof.status()).toBe(403);
});
