import "server-only";
import { pdfFileName } from "@/lib/print-rules";

/** A PDF shown in the browser, or downloaded when the URL has `?unduh`. */
export function pdfResponse(request: Request, pdf: Uint8Array, documentNumber: string) {
  const download = new URL(request.url).searchParams.has("unduh");
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${pdfFileName(documentNumber)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export const notFoundResponse = () => new Response("Tidak ditemukan.", { status: 404 });
export const forbiddenResponse = () => new Response("Akses ditolak.", { status: 403 });
