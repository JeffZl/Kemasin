import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");

/** Ids of existing staging records (read only). */
async function ids() {
  return withDb(async (db) => {
    const invoice = (
      await db.query<{ id: string; number: string }>(
        `select id, number from invoices where status <> 'cancelled' order by "createdAt" limit 1`,
      )
    ).rows[0];
    const own = (
      await db.query<{ id: string; number: string }>(
        `select d.id, d.number from deliveries d join profiles p on p.id = d."driverId"
         where p.email = $1 order by d."createdAt" limit 1`,
        [USERS.driver.email],
      )
    ).rows[0];
    const other = (
      await db.query<{ id: string }>(
        `select d.id from deliveries d left join profiles p on p.id = d."driverId"
         where p.email is distinct from $1 order by d."createdAt" limit 1`,
        [USERS.driver.email],
      )
    ).rows[0];
    return { invoice, own, other };
  });
}

test("owner prints an invoice as PDF and downloads it", async ({ page }) => {
  const { invoice } = await ids();
  await login(page, USERS.owner.email);
  await page.goto(`/invoice/${invoice.id}`);
  await expect(page.getByRole("link", { name: "Cetak PDF" })).toHaveAttribute(
    "href",
    `/invoice/${invoice.id}/pdf`,
  );
  const inline = await page.request.get(`/invoice/${invoice.id}/pdf`);
  expect(inline.status()).toBe(200);
  expect(inline.headers()["content-type"]).toBe("application/pdf");
  expect((await inline.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const download = await page.request.get(`/invoice/${invoice.id}/pdf?unduh`);
  expect(download.headers()["content-disposition"]).toBe(
    `attachment; filename="${invoice.number.replaceAll("/", "-")}.pdf"`,
  );
});

test("a driver prints only their own delivery notes and no invoices", async ({ page }) => {
  const { invoice, own, other } = await ids();
  await login(page, USERS.driver.email);
  if (own) {
    const res = await page.request.get(`/pengiriman/${own.id}/pdf`);
    expect(res.status()).toBe(200);
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  if (other) expect((await page.request.get(`/pengiriman/${other.id}/pdf`)).status()).toBe(404);
  expect((await page.request.get(`/invoice/${invoice.id}/pdf`)).status()).toBe(403);
});

test("owner exports the filtered sales list to Excel", async ({ page }) => {
  await login(page, USERS.owner.email);
  await page.goto("/penjualan?status=completed&page=2");
  const button = page.getByTestId("export-excel");
  await expect(button).toHaveAttribute("href", "/ekspor/penjualan?status=completed");
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  expect(download.suggestedFilename()).toMatch(/^penjualan-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const res = await page.request.get("/ekspor/penjualan?status=completed");
  expect(res.headers()["content-type"]).toBe(
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  // An .xlsx file is a zip package.
  expect((await res.body()).subarray(0, 2).toString()).toBe("PK");
});

test("export buttons follow the export permission", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto("/piutang");
  await expect(page.getByTestId("export-excel")).toBeVisible();
  await page.goto("/laporan");
  await expect(page.getByTestId("export-excel")).toBeVisible();
  // Finance may view sales orders but not export them.
  await page.goto("/penjualan");
  await expect(page.getByTestId("export-excel")).toHaveCount(0);
  expect((await page.request.get("/ekspor/penjualan")).status()).toBe(403);
  expect((await page.request.get("/ekspor/tidak-ada")).status()).toBe(404);
});
