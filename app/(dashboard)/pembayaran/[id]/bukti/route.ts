import { z } from "zod";
import { checkPageAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { signedUrl } from "@/lib/storage";

/**
 * Opens a payment's proof: checks access, then redirects to a signed link to the private
 * file that is valid for one minute. Pages link here, so they never hold a signed URL
 * that could expire while the page is open.
 */
export async function GET(_request: Request, ctx: RouteContext<"/pembayaran/[id]/bukti">) {
  const { allowed } = await checkPageAccess("pembayaran");
  if (!allowed) return new Response("Akses ditolak.", { status: 403 });
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new Response("Tidak ditemukan.", { status: 404 });

  const payment = await db.payment.findUnique({ where: { id }, select: { proofPath: true } });
  if (!payment?.proofPath) return new Response("Tidak ditemukan.", { status: 404 });
  const url = await signedUrl("paymentProof", payment.proofPath, 60);
  if (!url) return new Response("Bukti tidak bisa dibuka saat ini.", { status: 502 });
  return new Response(null, {
    status: 307,
    headers: { Location: url, "Cache-Control": "private, no-store" },
  });
}
