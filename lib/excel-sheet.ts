/** Turns rows and column definitions into spreadsheet cells. Pure, so it is unit tested. */

import type { Cell } from "write-excel-file/node";

type Numeric = number | string | { toString(): string };

export type ExcelKind = "text" | "money" | "number" | "integer" | "date";

export type ExcelColumn<T> = {
  header: string;
  kind?: ExcelKind;
  /** In characters. */
  width?: number;
  value: (row: T) => Numeric | Date | null | undefined;
};

export type ExcelSheet<T> = { name: string; columns: ExcelColumn<T>[]; rows: T[] };

export type ExcelCell = Cell;

const DEFAULT_WIDTH: Record<ExcelKind, number> = {
  text: 24,
  money: 16,
  number: 12,
  integer: 10,
  date: 12,
};

function cell(kind: ExcelKind, value: Numeric | Date | null | undefined): ExcelCell {
  if (value === null || value === undefined || value === "") return null;
  switch (kind) {
    case "date":
      return value instanceof Date
        ? { value, type: Date, format: "dd/mm/yyyy" }
        : { value: String(value), type: String, format: "@" };
    case "money":
      return { value: Number(value.toString()), type: Number, format: "#,##0" };
    case "integer":
      return { value: Number(value.toString()), type: Number, format: "#,##0" };
    case "number":
      // General format: 33 stays 33 and 2.5 stays 2.5 (no trailing separator).
      return { value: Number(value.toString()), type: Number };
    default:
      // Text format so codes, phone numbers and NPWP are never read as numbers.
      return { value: String(value), type: String, format: "@" };
  }
}

/** Header row plus one row per item, with column widths. */
export function sheetCells<T>(sheet: ExcelSheet<T>) {
  const header: ExcelCell[] = sheet.columns.map((c) => ({
    value: c.header,
    type: String,
    fontWeight: "bold",
    backgroundColor: "#F3F4F6",
  }));
  const rows = sheet.rows.map((row) =>
    sheet.columns.map((c) => cell(c.kind ?? "text", c.value(row))),
  );
  return {
    data: [header, ...rows],
    columns: sheet.columns.map((c) => ({ width: c.width ?? DEFAULT_WIDTH[c.kind ?? "text"] })),
  };
}

/** Excel limits sheet names to 31 characters without []:*?/\ */
export const sheetName = (name: string) => name.replace(/[[\]:*?/\\]/g, " ").slice(0, 31);

/** "penjualan" + 2026-12-19 → "penjualan-2026-12-19.xlsx" */
export const excelFileName = (base: string, isoDate: string) => `${base}-${isoDate}.xlsx`;
