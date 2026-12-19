import { z } from "zod";
import { checkPageAccess } from "@/lib/auth";
import { isDriver } from "@/lib/delivery-rules";
import { forbiddenResponse, notFoundResponse, pdfResponse } from "@/lib/pdf-response";
import { renderDeliveryNotePdf } from "@/lib/print-render";
import { getDeliveryNotePrint } from "@/lib/queries/print";

/** The delivery note as a PDF; a driver gets only their own trips, like the detail page. */
export async function GET(request: Request, ctx: RouteContext<"/pengiriman/[id]/pdf">) {
  const { user, allowed } = await checkPageAccess("pengiriman");
  if (!allowed) return forbiddenResponse();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return notFoundResponse();
  const data = await getDeliveryNotePrint(id);
  if (!data || (isDriver(user.role) && data.delivery.driverId !== user.id)) {
    return notFoundResponse();
  }
  return pdfResponse(request, await renderDeliveryNotePdf(data), data.delivery.number);
}
