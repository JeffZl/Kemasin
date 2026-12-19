import { FileSpreadsheet } from "lucide-react";
import { type SearchParams, withParams } from "@/lib/list-params";

/**
 * Downloads the list as Excel with the filters now on screen (all pages, not just this
 * one). Render it only for users with the module's `export` permission.
 */
export function ExportButton({ modul, params }: { modul: string; params: SearchParams }) {
  const query = withParams(params, { page: undefined, dihapus: undefined });
  return (
    <a href={`/ekspor/${modul}${query}`} className="btn btn-secondary" data-testid="export-excel">
      <FileSpreadsheet aria-hidden />
      Ekspor Excel
    </a>
  );
}
