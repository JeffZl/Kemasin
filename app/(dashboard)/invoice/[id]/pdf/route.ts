import { z } from "zod";
import { checkPageAccess } from "@/lib/auth";
import { forbiddenResponse, notFoundResponse, pdfResponse } from "@/lib/pdf-response";
import { renderInvoicePdf } from "@/lib/print-render";
import { getInvoicePrint } from "@/lib/queries/print";

/** The invoice as a PDF, for anyone who may view invoices. */
export async function GET(request: Request, ctx: RouteContext<"/invoice/[id]/pdf">) {
  const { allowed } = await checkPageAccess("invoice");
  if (!allowed) return forbiddenResponse();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return notFoundResponse();
  const data = await getInvoicePrint(id);
  if (!data) return notFoundResponse();
  return pdfResponse(request, await renderInvoicePdf(data), data.invoice.number);
}
