import { expect, test } from "@playwright/test";
import { STAFF_PASSWORD, USERS, login, withDb } from "./helpers";

test.skip(!STAFF_PASSWORD, "SEED_STAFF_PASSWORD is not set");

const MARK = `e2e-notif-${Date.now()}`;

/** Inserts a notification for a user; returns its id. */
async function insertFor(email: string, title: string, href: string) {
  return withDb(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      `insert into notifications (id, "userId", kind, title, body, href)
       select gen_random_uuid(), id, 'invoice_created', $2, 'Dibuat oleh tes e2e', $3
       from profiles where email = $1
       returning id`,
      [email, title, href],
    );
    return rows[0].id;
  });
}

test.afterAll(async () => {
  await withDb((db) => db.query(`delete from notifications where title like $1`, [`${MARK}%`]));
});

test("a notification shows in the bell and opens its page", async ({ page }) => {
  const id = await insertFor(USERS.finance.email, `${MARK} untuk finance`, "/invoice");
  const other = `${MARK} untuk gudang`;
  await insertFor(USERS.gudang.email, other, "/stok");

  await login(page, USERS.finance.email);
  await expect(page.getByTestId("notification-count")).toBeVisible();
  await page.getByTestId("notification-bell").click();
  const item = page.getByTestId("notification-item").filter({ hasText: `${MARK} untuk finance` });
  await expect(item).toHaveAttribute("data-unread", "true");
  // Someone else's notification never shows.
  await expect(page.getByText(other)).toHaveCount(0);

  await item.click();
  await expect(page).toHaveURL(/\/invoice$/);
  const readAt = await withDb(async (db) => {
    const { rows } = await db.query(`select "readAt" from notifications where id = $1`, [id]);
    return rows[0].readAt;
  });
  expect(readAt).not.toBeNull();
});

test("the notifications page filters unread and marks all read", async ({ page }) => {
  await insertFor(USERS.finance.email, `${MARK} belum dibaca`, "/piutang");
  await login(page, USERS.finance.email);
  await page.goto("/notifikasi?status=belum");
  await expect(page.getByText(`${MARK} belum dibaca`)).toBeVisible();
  await page.getByRole("button", { name: "Tandai semua dibaca" }).click();
  await expect(page.getByText("Semua sudah dibaca")).toBeVisible();
  await expect(page.getByTestId("notification-count")).toHaveCount(0);
});

test("the app can be installed without signing in", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  const body = await manifest.json();
  expect(body.display).toBe("standalone");
  expect(body.icons.map((i: { purpose: string }) => i.purpose)).toContain("maskable");

  const sw = await request.get("/sw.js", { maxRedirects: 0 });
  expect(sw.status()).toBe(200);
  expect(sw.headers()["cache-control"]).toContain("no-store");

  for (const path of ["/offline.html", "/icons/icon-192.png", "/icons/maskable-512.png"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(200);
  }
});
