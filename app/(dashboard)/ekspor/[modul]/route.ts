import { checkPageAccess, hasPermission } from "@/lib/auth";
import { jakartaToday } from "@/lib/dates";
import { toXlsx } from "@/lib/excel";
import { excelFileName } from "@/lib/excel-sheet";
import { EXPORTS, ExportTooLargeError, MAX_EXPORT_ROWS } from "@/lib/exports";
import type { SearchParams } from "@/lib/list-params";
import { formatNumber } from "@/lib/utils";

function message(status: number, text: string) {
  const html = `<!doctype html><html lang="id"><meta charset="utf-8"><title>Ekspor</title><body style="font-family:system-ui;padding:2rem"><p>${text}</p><p><a href="javascript:history.back()">Kembali</a></p></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

/**
 * A list as an .xlsx file, with the same filters as the list page (taken from the query
 * string). Needs the module's `export` permission.
 */
export async function GET(request: Request, ctx: RouteContext<"/ekspor/[modul]">) {
  const { modul } = await ctx.params;
  const spec = Object.hasOwn(EXPORTS, modul) ? EXPORTS[modul] : undefined;
  if (!spec) return message(404, "Data ini tidak bisa diekspor.");
  const { user, allowed } = await checkPageAccess(spec.module, "export");
  if (!allowed) return message(403, "Anda tidak memiliki akses untuk mengekspor data ini.");

  const params: SearchParams = Object.fromEntries(new URL(request.url).searchParams);
  let sheets;
  try {
    sheets = await spec.build({
      params,
      can: (module, action) => hasPermission(user.role, module, action),
    });
  } catch (error) {
    if (error instanceof ExportTooLargeError) {
      return message(
        413,
        `Data terlalu banyak untuk diekspor (lebih dari ${formatNumber(MAX_EXPORT_ROWS)} baris). Persempit filter lalu coba lagi.`,
      );
    }
    throw error;
  }
  const file = await toXlsx(sheets);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${excelFileName(spec.file, jakartaToday())}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
