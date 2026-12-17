import type { PrismaClient } from "@/generated/prisma/client";

export const DOCUMENT_PREFIXES = {
  pre_order: "PRE",
  sales_order: "SO",
  purchase_order: "PO",
  goods_receipt: "GR",
  invoice: "INV",
  payment: "PAY",
  delivery: "SJ",
  customer_return: "RC",
  supplier_return: "RS",
} as const;

export type DocumentType = keyof typeof DOCUMENT_PREFIXES;

/** Year and month in WIB, so a document made at 00:30 WIB on the 1st belongs to the new month. */
function jakartaPeriod(date: Date): { year: string; month: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { year: get("year"), month: get("month") };
}

/** Counter key per type and month, e.g. "SO-202612". Numbers restart every month. */
export function counterKey(type: DocumentType, date: Date): string {
  const { year, month } = jakartaPeriod(date);
  return `${DOCUMENT_PREFIXES[type]}-${year}${month}`;
}

/** e.g. "SO/2612/0037". */
export function formatDocumentNumber(type: DocumentType, date: Date, sequence: number): string {
  const { year, month } = jakartaPeriod(date);
  return `${DOCUMENT_PREFIXES[type]}/${year.slice(2)}${month}/${String(sequence).padStart(4, "0")}`;
}

type QueryClient = Pick<PrismaClient, "$queryRaw">;

/**
 * Next document number. A single INSERT … ON CONFLICT DO UPDATE … RETURNING is atomic
 * in Postgres, so concurrent requests can never receive the same number. Call it inside
 * the same transaction that creates the document so a rollback doesn't burn a number
 * (gaps are still possible if the transaction fails later, which is acceptable).
 */
export async function nextDocumentNumber(
  client: QueryClient,
  type: DocumentType,
  date: Date = new Date(),
): Promise<string> {
  const key = counterKey(type, date);
  const rows = await client.$queryRaw<{ value: number }[]>`
    INSERT INTO "document_counters" ("key", "value", "updatedAt")
    VALUES (${key}, 1, now())
    ON CONFLICT ("key") DO UPDATE
      SET "value" = "document_counters"."value" + 1, "updatedAt" = now()
    RETURNING "value"`;
  const value = rows[0]?.value;
  if (value === undefined) throw new Error(`Failed to allocate a number for ${key}`);
  return formatDocumentNumber(type, date, value);
}
