import "server-only";
import writeXlsxFile from "write-excel-file/node";
import { type ExcelSheet, sheetCells, sheetName } from "@/lib/excel-sheet";

/** One .xlsx file with a frozen, bold header row on every sheet. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each sheet has its own row type
export async function toXlsx(sheets: ExcelSheet<any>[]) {
  return writeXlsxFile(
    sheets.map((sheet) => {
      const { data, columns } = sheetCells(sheet);
      return { sheet: sheetName(sheet.name), data, columns, stickyRowsCount: 1 };
    }),
    { fontFamily: "Calibri", fontSize: 11 },
  ).toBuffer();
}
