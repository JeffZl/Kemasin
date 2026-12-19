import { type Page, expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");
test.describe.configure({ mode: "serial" });

const stamp = Date.now();
const code = `E2E-P-${stamp}`;
const customerName = `Toko Bayar E2E ${stamp}`;
const customerLabel = `${customerName} (${code})`;
// Invoice 1 is past due (Rp 300.000), invoice 2 is not due yet (Rp 200.000).
const numbers = [`E2E/${stamp}/1`, `E2E/${stamp}/2`];
const invoiceIds: string[] = [];
let paymentUrl = "";

test.beforeAll(async () => {
  await withDb(async (db) => {
    const c = await db.query<{ id: string }>(
      `insert into customers (id, code, name, "segmentId", "creditLimit", "paymentTermDays", "updatedAt")
       values (gen_random_uuid(), $1, $2,
         (select id from customer_segments order by "sortOrder", name limit 1), 0, 14, now()) returning id`,
      [code, customerName],
    );
    const so = await db.query<{ id: string }>(
      `insert into sales_orders (id, number, "customerId", "warehouseId", status, "orderDate", "includeTax", "taxRate",
         subtotal, "taxAmount", total, "createdById", "updatedAt")
       values (gen_random_uuid(), $1, $2, (select id from warehouses where code = 'GDG-UTM'), 'completed',
         current_date - 30, false, 0, 500000, 0, 500000, (select id from profiles where email = $3), now())
       returning id`,
      [`SO-E2E-${stamp}`, c.rows[0].id, USERS.owner.email],
    );
    for (const [number, total, due] of [
      [numbers[0], 300000, -10],
      [numbers[1], 200000, 20],
    ] as const) {
      const inv = await db.query<{ id: string }>(
        `insert into invoices (id, number, "salesOrderId", "customerId", "issueDate", "dueDate", subtotal, "taxAmount",
           total, "createdById", "updatedAt")
         values (gen_random_uuid(), $1, $2, $3, current_date - 24, current_date + $4::int, $5, 0, $5,
           (select id from profiles where email = $6), now())
         returning id`,
        [number, so.rows[0].id, c.rows[0].id, due, total, USERS.owner.email],
      );
      invoiceIds.push(inv.rows[0].id);
    }
  });
});

test.afterAll(async () => {
  await withDb(async (db) => {
    const customer = `(select id from customers where code = $1)`;
    await db.query(`delete from payments where "customerId" in ${customer}`, [code]);
    await db.query(`delete from invoices where "customerId" in ${customer}`, [code]);
    await db.query(`delete from sales_orders where "customerId" in ${customer}`, [code]);
    await db.query(`delete from customers where code = $1`, [code]);
  });
});

/** The status badge, so other text with the same word doesn't match. */
const badge = (page: Page, text: string) =>
  page.locator(".badge").filter({ hasText: new RegExp(`^${text}$`) });

test("sales sees the customer's aging but cannot record payments", async ({ page }) => {
  await login(page, USERS.sales.email);
  await page.goto(`/piutang?q=${code}`);
  const row = page.getByTestId("receivable-row");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(customerName);
  await expect(row).toContainText(/lewat (9|10|11) hari/);
  await expect(row.locator("td").nth(2)).toHaveText(/Rp\s?200\.000/);
  await expect(row.locator("td").nth(3)).toHaveText(/Rp\s?300\.000/);
  await expect(row.locator("td").last()).toHaveText(/Rp\s?500\.000/);

  await page.goto(`/invoice/${invoiceIds[0]}`);
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?300\.000/);
  await expect(page.getByRole("link", { name: "Catat pembayaran" })).toHaveCount(0);
});

test("finance records a payment that pays the oldest invoice first", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto("/pembayaran/baru");
  await page.getByRole("button", { name: "Simpan pembayaran" }).click();
  await expect(page.getByText("Pilih customer.")).toBeVisible();

  await page.getByLabel("Customer").selectOption({ label: customerLabel });
  await expect(page.getByTestId("customer-outstanding")).toContainText(/Rp\s?500\.000/);
  await page.getByLabel("Jumlah (Rp)").fill("600000");
  await page.getByRole("button", { name: "Simpan pembayaran" }).click();
  await expect(
    page.getByText(/Jumlah melebihi total piutang customer \(Rp\s?500\.000\)/),
  ).toBeVisible();

  await page.getByLabel("Jumlah (Rp)").fill("350000");
  const rows = page.getByTestId("allocation-row");
  await expect(rows.nth(0)).toContainText(numbers[0]);
  await expect(rows.nth(0).locator("td").last()).toHaveText(/Rp\s?300\.000/);
  await expect(rows.nth(1).locator("td").last()).toHaveText(/Rp\s?50\.000/);
  await page.getByLabel("Referensi").fill("TRF-E2E");
  await page.getByRole("button", { name: "Simpan pembayaran" }).click();

  await expect(page).toHaveURL(/\/pembayaran\/[0-9a-f-]{36}$/);
  paymentUrl = page.url();
  await expect(page.getByRole("heading", { name: /PAY\/\d{4}\/\d{4}/ })).toBeVisible();
  await expect(page.getByTestId("payment-amount")).toHaveText(/Rp\s?350\.000/);
  await expect(page.getByTestId("allocation")).toHaveCount(2);

  await page.goto(`/invoice/${invoiceIds[0]}`);
  await expect(badge(page, "Lunas")).toBeVisible();
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?0/);
  await page.goto(`/invoice/${invoiceIds[1]}`);
  await expect(badge(page, "Dibayar sebagian")).toBeVisible();
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?150\.000/);
});

test("paying one invoice from its page settles it", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto(`/invoice/${invoiceIds[1]}`);
  await page.getByRole("link", { name: "Catat pembayaran" }).click();
  await expect(page).toHaveURL(/invoice=/);
  await expect(page.getByLabel("Jumlah (Rp)")).toHaveValue("150000");
  await expect(page.getByLabel(`Alokasi ${numbers[1]}`)).toHaveValue("150000");
  await expect(page.getByTestId("allocation-summary")).toHaveText(
    "Seluruh pembayaran sudah dialokasikan.",
  );
  await page.getByRole("button", { name: "Simpan pembayaran" }).click();
  await expect(page).toHaveURL(/\/pembayaran\/[0-9a-f-]{36}$/);

  await page.goto(`/invoice/${invoiceIds[1]}`);
  await expect(badge(page, "Lunas")).toBeVisible();
  await expect(page.getByTestId("payment")).toHaveCount(2);
  await page.goto(`/piutang?q=${code}`);
  await expect(page.getByText("Tidak ada piutang yang cocok")).toBeVisible();
});

test("deleting a payment reopens the invoices it paid", async ({ page }) => {
  await login(page, USERS.finance.email);
  await page.goto(paymentUrl);
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Hapus pembayaran" }).click();
  await expect(page).toHaveURL(/\/pembayaran\?dihapus=1$/);
  await expect(page.getByText("Pembayaran dihapus.", { exact: false })).toBeVisible();

  await page.goto(`/invoice/${invoiceIds[0]}`);
  await expect(badge(page, "Belum dibayar")).toBeVisible();
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?300\.000/);
  await page.goto(`/invoice/${invoiceIds[1]}`);
  await expect(page.getByTestId("invoice-remaining")).toHaveText(/Rp\s?50\.000/);
});
