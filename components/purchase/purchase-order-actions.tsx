"use client";

import { Ban, CheckCircle2, PackageCheck, Send } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { purchaseOrderStepAction } from "@/app/actions/purchase-orders";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import type { PurchaseOrderStatus } from "@/generated/prisma/enums";
import { IDLE } from "@/lib/action-state";

type Props = {
  orderId: string;
  number: string;
  status: PurchaseOrderStatus;
  /** May order, close and cancel the PO (pembelian:create). */
  canManage: boolean;
  /** May record goods receipts (pembelian:edit). */
  canReceive: boolean;
};

export function PurchaseOrderActions({ orderId, number, status, canManage, canReceive }: Props) {
  const [state, formAction] = useActionState(purchaseOrderStepAction, IDLE);

  const hidden = (step: string) => (
    <>
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="step" value={step} />
    </>
  );
  const receiving = status === "ordered" || status === "partially_received";

  return (
    <section className="card flex flex-col gap-4" aria-label="Proses PO">
      <h2 className="text-sm font-semibold text-foreground">Proses</h2>
      <FormMessage state={state} />

      {canManage && status === "draft" ? (
        <form action={formAction} className="flex flex-col gap-3">
          {hidden("order")}
          <p className="text-sm text-muted">
            Tandai dipesan setelah PO dikirim ke supplier. Setelah itu PO tidak bisa diubah.
          </p>
          <SubmitButton pendingText="Memproses…">
            <Send aria-hidden />
            Pesan ke supplier
          </SubmitButton>
        </form>
      ) : null}

      {receiving ? (
        canReceive ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted">Catat barang yang datang. Stok gudang bertambah.</p>
            <Link href={`/pembelian/${orderId}/terima`} className="btn btn-primary">
              <PackageCheck aria-hidden />
              Terima barang
            </Link>
          </div>
        ) : (
          <p className="text-sm text-muted">Menunggu barang dari supplier.</p>
        )
      ) : null}

      {canManage && (status === "partially_received" || status === "received") ? (
        <form
          action={formAction}
          className="flex flex-col gap-3 border-t border-border pt-4"
          onSubmit={(e) => {
            if (
              status === "partially_received" &&
              !confirm(`Tutup ${number}? Sisa barang yang belum diterima tidak akan ditunggu lagi.`)
            ) {
              e.preventDefault();
            }
          }}
        >
          {hidden("complete")}
          {status === "partially_received" ? (
            <p className="text-sm text-muted">
              Tutup PO jika sisa barang tidak akan dikirim supplier.
            </p>
          ) : null}
          <SubmitButton
            variant={status === "received" ? "primary" : "secondary"}
            pendingText="Memproses…"
          >
            <CheckCircle2 aria-hidden />
            {status === "received" ? "Selesaikan PO" : "Tutup PO"}
          </SubmitButton>
        </form>
      ) : null}

      {canManage && (status === "draft" || status === "ordered") ? (
        <form
          action={formAction}
          className="border-t border-border pt-4"
          onSubmit={(e) => {
            if (!confirm(`Batalkan ${number}?`)) e.preventDefault();
          }}
        >
          {hidden("cancel")}
          <SubmitButton variant="secondary" pendingText="Membatalkan…">
            <Ban aria-hidden />
            Batalkan PO
          </SubmitButton>
        </form>
      ) : null}

      {status === "draft" && !canManage ? (
        <p className="text-sm text-muted">PO masih draft.</p>
      ) : null}
      {status === "completed" || status === "cancelled" ? (
        <p className="text-sm text-muted">
          {status === "completed" ? "PO sudah selesai." : "PO dibatalkan."} Tidak ada proses lagi.
        </p>
      ) : null}
    </section>
  );
}
