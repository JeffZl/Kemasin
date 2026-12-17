import { Prisma, type PrismaClient } from "@/generated/prisma/client";

/** Codes for master data, e.g. CUS-016. Unlike documents they never restart. */
const MASTER_CODES = {
  customer: { prefix: "CUS", table: "customers" },
  supplier: { prefix: "SUP", table: "suppliers" },
} as const;

export type MasterCodeType = keyof typeof MASTER_CODES;

export function formatMasterCode(type: MasterCodeType, sequence: number): string {
  return `${MASTER_CODES[type].prefix}-${String(sequence).padStart(3, "0")}`;
}

type QueryClient = Pick<PrismaClient, "$queryRaw">;

/**
 * Next code, atomically (same INSERT … ON CONFLICT pattern as document numbers). The
 * first call starts from the highest existing code, so seeded or imported rows are
 * never reused.
 */
export async function nextMasterCode(client: QueryClient, type: MasterCodeType): Promise<string> {
  const { prefix, table } = MASTER_CODES[type];
  const pattern = `^${prefix}-(\\d+)$`;
  const rows = await client.$queryRaw<{ value: number }[]>`
    INSERT INTO "document_counters" ("key", "value", "updatedAt")
    VALUES (
      ${prefix},
      (SELECT COALESCE(MAX(substring("code" from ${pattern})::int), 0) + 1 FROM ${Prisma.raw(`"${table}"`)}),
      now()
    )
    ON CONFLICT ("key") DO UPDATE
      SET "value" = "document_counters"."value" + 1, "updatedAt" = now()
    RETURNING "value"`;
  const value = rows[0]?.value;
  if (value === undefined) throw new Error(`Failed to allocate a ${prefix} code`);
  return formatMasterCode(type, value);
}
