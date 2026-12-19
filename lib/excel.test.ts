// @vitest-environment node
import writeXlsxFile from "write-excel-file/node";
import { describe, expect, it } from "vitest";
import { type ExcelSheet, excelFileName, sheetCells, sheetName } from "./excel-sheet";

type Row = { code: string; date: Date; total: string; qty: string; note: string | null };

const sheet: ExcelSheet<Row> = {
  name: "Penjualan",
  columns: [
    { header: "Kode", value: (r) => r.code },
    { header: "Tanggal", kind: "date", value: (r) => r.date },
    { header: "Total", kind: "money", value: (r) => r.total, width: 20 },
    { header: "Qty", kind: "number", value: (r) => r.qty },
    { header: "Catatan", value: (r) => r.note },
  ],
  rows: [
    {
      code: "0812",
      date: new Date("2026-12-19T00:00:00Z"),
      total: "1110000.00",
      qty: "2.5",
      note: null,
    },
  ],
};

describe("excel sheet", () => {
  it("builds a bold header and typed cells", () => {
    const { data, columns } = sheetCells(sheet);
    expect(data[0]?.map((c) => (c as { value?: unknown } | null)?.value)).toEqual([
      "Kode",
      "Tanggal",
      "Total",
      "Qty",
      "Catatan",
    ]);
    expect(data[0]?.[0]).toMatchObject({ fontWeight: "bold" });
    expect(data[1]).toEqual([
      // Text stays text, so "0812" keeps its leading zero.
      { value: "0812", type: String, format: "@" },
      { value: new Date("2026-12-19T00:00:00Z"), type: Date, format: "dd/mm/yyyy" },
      { value: 1110000, type: Number, format: "#,##0" },
      { value: 2.5, type: Number },
      null,
    ]);
    expect(columns.map((c) => c.width)).toEqual([24, 12, 20, 12, 24]);
  });

  it("names sheets and files safely", () => {
    expect(sheetName("Top produk / customer: [2026]")).toBe("Top produk   customer   2026 ");
    expect(sheetName("x".repeat(40))).toHaveLength(31);
    expect(excelFileName("penjualan", "2026-12-19")).toBe("penjualan-2026-12-19.xlsx");
  });

  it("writes a real xlsx file", async () => {
    const { data, columns } = sheetCells(sheet);
    const buffer = await writeXlsxFile([{ sheet: "Penjualan", data, columns }]).toBuffer();
    // An .xlsx file is a zip package.
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
  });
});
