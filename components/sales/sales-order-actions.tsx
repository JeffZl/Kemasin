"use client";

import { Ban, CheckCircle2, PackageCheck, Truck } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { salesOrderStepAction } from "@/app/actions/sales-orders";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import type { SalesOrderStatus } from "@/generated/prisma/enums";

type Props = {
  orderId: string;
  number: string;
  status: SalesOrderStatus;
  /** Set when confirming would exceed the credit limit. */
  credit: { exceededBy: string; canOverride: boolean } | null;
  /** Lines without enough stock, when the order is waiting to ship. */
  shortages: string[];
  /** A delivery note the order is moving through; shipping and completing happen there. */
  openDelivery: { id: string; number: string } | null;
};

export function SalesOrderActions({
  orderId,
  number,
  status,
  credit,
  shortages,
  openDelivery,
}: Props) {
  const [state, formAction] = useActionState(salesOrderStepAction, IDLE);

  const hidden = (step: string) => (
    <>
      <input type="hidden" name="id" value={orderId} />
      <input type="hidden" name="step" value={step} />
    </>
  );

  return (
    <section className="card flex flex-col gap-4" aria-label="Proses SO">
      <h2 className="text-sm font-semibold text-foreground">Proses</h2>
      <FormMessage state={state} />

      {status === "draft" ? (
        credit && !credit.canOverride ? (
          <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-text">
            SO ini melebihi limit kredit customer sebesar {credit.exceededBy}. Minta owner atau
            admin untuk mengonfirmasi.
          </p>
        ) : (
          <form action={formAction} className="flex flex-col gap-3">
            {hidden("confirm")}
            {credit ? (
              <div className="flex flex-col gap-2">
                <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-text">
                  Melebihi limit kredit sebesar {credit.exceededBy}. Anda bisa tetap mengonfirmasi
                  dengan alasan.
                </p>
                <label htmlFor="overrideReason" className="form-label">
                  Alasan persetujuan
                </label>
                <textarea
                  id="overrideReason"
                  name="overrideReason"
                  rows={2}
                  className="form-input"
                />
              </div>
            ) : null}
            <SubmitButton pendingText="Mengonfirmasi…">
              <CheckCircle2 aria-hidden />
              Konfirmasi SO
            </SubmitButton>
          </form>
        )
      ) : null}

      {openDelivery && (status === "confirmed" || status === "shipping") ? (
        <p className="rounded-lg bg-info-soft p-3 text-sm text-info-text">
          Barang dikirim lewat surat jalan{" "}
          <Link href={`/pengiriman/${openDelivery.id}`} className="font-mono underline">
            {openDelivery.number}
          </Link>
          . Stok dan status SO mengikuti surat jalan.
        </p>
      ) : null}

      {status === "confirmed" && !openDelivery ? (
        <form
          action={formAction}
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            if (!confirm(`Kirim ${number}? Stok akan dikurangi dari gudang.`)) e.preventDefault();
          }}
        >
          {hidden("ship")}
          {shortages.length > 0 ? (
            <div className="rounded-lg bg-warning-soft p-3 text-sm text-warning-text">
              <p className="font-medium">Stok belum cukup:</p>
              <ul className="mt-1 list-disc pl-5">
                {shortages.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted">Stok cukup untuk semua baris.</p>
          )}
          <SubmitButton pendingText="Memproses…">
            <Truck aria-hidden />
            Kirim barang
          </SubmitButton>
        </form>
      ) : null}

      {status === "shipping" && !openDelivery ? (
        <form action={formAction} className="flex flex-col gap-3">
          {hidden("complete")}
          <p className="text-sm text-muted">
            Tandai selesai setelah barang diterima customer. Invoice dibuat otomatis.
          </p>
          <SubmitButton pendingText="Memproses…">
            <PackageCheck aria-hidden />
            Selesaikan SO
          </SubmitButton>
        </form>
      ) : null}

      {status === "draft" || status === "confirmed" ? (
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
            Batalkan SO
          </SubmitButton>
        </form>
      ) : null}

      {status === "completed" || status === "cancelled" ? (
        <p className="text-sm text-muted">
          {status === "completed" ? "SO sudah selesai." : "SO dibatalkan."} Tidak ada proses lagi.
        </p>
      ) : null}
    </section>
  );
}
