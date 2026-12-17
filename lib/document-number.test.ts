import { describe, expect, it } from "vitest";
import { counterKey, formatDocumentNumber, nextDocumentNumber } from "./document-number";

describe("document numbers", () => {
  it("formats prefix, period and a 4-digit sequence", () => {
    const date = new Date("2026-12-17T03:00:00Z");
    expect(formatDocumentNumber("sales_order", date, 37)).toBe("SO/2612/0037");
    expect(formatDocumentNumber("delivery", date, 1)).toBe("SJ/2612/0001");
    expect(counterKey("invoice", date)).toBe("INV-202612");
  });

  it("uses the WIB month at the month boundary", () => {
    // 2026-12-31 18:30 UTC is 2027-01-01 01:30 WIB
    const date = new Date("2026-12-31T18:30:00Z");
    expect(counterKey("sales_order", date)).toBe("SO-202701");
  });

  it("builds the number from the counter returned by the database", async () => {
    const calls: unknown[][] = [];
    const client = {
      $queryRaw: (async (...args: unknown[]) => {
        calls.push(args);
        return [{ value: 12 }];
      }) as never,
    };
    const number = await nextDocumentNumber(client, "purchase_order", new Date("2026-03-05"));
    expect(number).toBe("PO/2603/0012");
    expect(calls[0]).toContain("PO-202603");
  });
});
