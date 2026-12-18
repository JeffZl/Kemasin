"use client";

import { Ban, PackageCheck, PackageX, Truck } from "lucide-react";
import { useActionState, useState } from "react";
import { deliveryStepAction } from "@/app/actions/deliveries";
import { FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { IDLE } from "@/lib/action-state";
import type { DeliveryStatus } from "@/generated/prisma/enums";

type Props = {
  deliveryId: string;
  number: string;
  status: DeliveryStatus;
  /** Driver and vehicle are both set. */
  ready: boolean;
  /** The order is still confirmed, so departing takes stock out. */
  shipsOrder: boolean;
  canCancel: boolean;
};

export function DeliveryActions({
  deliveryId,
  number,
  status,
  ready,
  shipsOrder,
  canCancel,
}: Props) {
  const [state, formAction] = useActionState(deliveryStepAction, IDLE);
  const [recipientName, setRecipientName] = useState("");
  const [reason, setReason] = useState("");
  const [failing, setFailing] = useState(false);

  const hidden = (step: string) => (
    <>
      <input type="hidden" name="id" value={deliveryId} />
      <input type="hidden" name="step" value={step} />
    </>
  );

  return (
    <section className="card flex flex-col gap-4" aria-label="Proses pengiriman">
      <h2 className="text-sm font-semibold text-foreground">Proses</h2>
      <FormMessage state={state} />

      {status === "pending" ? (
        ready ? (
          <form
            action={formAction}
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              const stock = shipsOrder ? " Stok akan dikurangi dari gudang." : "";
              if (!confirm(`Berangkatkan ${number}?${stock}`)) e.preventDefault();
            }}
          >
            {hidden("depart")}
            <p className="text-sm text-muted">
              {shipsOrder
                ? "Saat berangkat, stok dikurangi dan SO berstatus dikirim."
                : "Barang SO ini sudah keluar dari gudang (kirim ulang)."}
            </p>
            <SubmitButton pendingText="Memproses…">
              <Truck aria-hidden />
              Berangkat
            </SubmitButton>
          </form>
        ) : (
          <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-text">
            Pilih driver dan kendaraan dulu lewat tombol Ubah.
          </p>
        )
      ) : null}

      {status === "on_the_way" ? (
        <>
          <form action={formAction} className="flex flex-col gap-3" noValidate>
            {hidden("deliver")}
            <Field label="Nama penerima" field="recipientName" state={state}>
              <input
                id="recipientName"
                name="recipientName"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="form-input"
                aria-invalid={fieldInvalid(state, "recipientName") || undefined}
                aria-describedby="recipientName-error"
              />
            </Field>
            <p className="text-sm text-muted">SO selesai dan invoice dibuat otomatis.</p>
            <SubmitButton pendingText="Memproses…">
              <PackageCheck aria-hidden />
              Tandai terkirim
            </SubmitButton>
          </form>

          <div className="border-t border-border pt-4">
            {failing ? (
              <form action={formAction} className="flex flex-col gap-3" noValidate>
                {hidden("fail")}
                <Field label="Alasan gagal kirim" field="reason" state={state}>
                  <textarea
                    id="reason"
                    name="reason"
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="form-input"
                    aria-invalid={fieldInvalid(state, "reason") || undefined}
                    aria-describedby="reason-error"
                  />
                </Field>
                <div className="flex gap-2">
                  <SubmitButton variant="danger" pendingText="Menyimpan…">
                    Simpan gagal kirim
                  </SubmitButton>
                  <button type="button" className="btn btn-ghost" onClick={() => setFailing(false)}>
                    Batal
                  </button>
                </div>
              </form>
            ) : (
              <button type="button" className="btn btn-secondary" onClick={() => setFailing(true)}>
                <PackageX aria-hidden />
                Gagal kirim
              </button>
            )}
          </div>
        </>
      ) : null}

      {status === "pending" && canCancel ? (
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
            Batalkan surat jalan
          </SubmitButton>
        </form>
      ) : null}

      {status === "delivered" ? (
        <p className="text-sm text-muted">Barang sudah diterima. Tidak ada proses lagi.</p>
      ) : null}
      {status === "failed" ? (
        <p className="text-sm text-muted">
          Pengiriman gagal. Buat surat jalan baru dari SO untuk mengirim ulang.
        </p>
      ) : null}
      {status === "cancelled" ? (
        <p className="text-sm text-muted">Surat jalan dibatalkan.</p>
      ) : null}
    </section>
  );
}
