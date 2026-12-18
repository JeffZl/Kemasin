"use client";

import { ArrowRightLeft, Ban, CheckCircle2, PackageCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { preOrderStepAction } from "@/app/actions/pre-orders";
import { FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { IDLE } from "@/lib/action-state";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/payment-rules";
import type { PreOrderStatus } from "@/generated/prisma/enums";

type Props = {
  preOrderId: string;
  number: string;
  status: PreOrderStatus;
  /** Formatted down payment, when there is one. */
  downPayment: string | null;
  today: string;
  /** Owner/admin may confirm the new SO over the credit limit with a reason. */
  canOverrideCredit: boolean;
  /** Some lines are already reserved (shown before allocating again). */
  partlyAllocated: boolean;
};

export function PreOrderActions({
  preOrderId,
  number,
  status,
  downPayment,
  today,
  canOverrideCredit,
  partlyAllocated,
}: Props) {
  const [state, formAction] = useActionState(preOrderStepAction, IDLE);
  const [dp, setDp] = useState({ paymentDate: today, method: "", reference: "" });
  const [reason, setReason] = useState("");

  const hidden = (step: string) => (
    <>
      <input type="hidden" name="id" value={preOrderId} />
      <input type="hidden" name="step" value={step} />
    </>
  );
  const dpInput = (field: keyof typeof dp) => ({
    id: field,
    name: field,
    value: dp[field],
    onChange: (e: { target: { value: string } }) =>
      setDp((v) => ({ ...v, [field]: e.target.value })),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, field) || undefined,
    "aria-describedby": `${field}-error`,
  });

  return (
    <section className="card flex flex-col gap-4" aria-label="Proses preorder">
      <h2 className="text-sm font-semibold text-foreground">Proses</h2>
      <FormMessage state={state} />

      {status === "draft" ? (
        <form action={formAction} className="flex flex-col gap-3" noValidate>
          {hidden("confirm")}
          {downPayment ? (
            <>
              <input type="hidden" name="hasDownPayment" value="true" />
              <p className="text-sm text-muted">
                DP <span className="font-medium text-foreground">{downPayment}</span> dicatat
                sebagai pembayaran.
              </p>
              <Field label="Tanggal bayar DP" field="paymentDate" state={state}>
                <input {...dpInput("paymentDate")} type="date" max={today} />
              </Field>
              <Field label="Metode DP" field="method" state={state}>
                <select {...dpInput("method")}>
                  <option value="">Pilih metode</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Referensi DP" field="reference" state={state} optional>
                <input {...dpInput("reference")} placeholder="No. transfer atau no. giro" />
              </Field>
            </>
          ) : null}
          <SubmitButton pendingText="Mengonfirmasi…">
            <CheckCircle2 aria-hidden />
            Konfirmasi preorder
          </SubmitButton>
        </form>
      ) : null}

      {status === "confirmed" ? (
        <form action={formAction} className="flex flex-col gap-3">
          {hidden("allocate")}
          <p className="text-sm text-muted">
            {partlyAllocated
              ? "Sebagian stok sudah dipesan untuk preorder ini. Alokasikan lagi setelah barang datang."
              : "Saat barang datang, pesan stok gudang untuk preorder ini agar tidak terjual ke SO lain."}
          </p>
          <SubmitButton pendingText="Mengalokasikan…">
            <PackageCheck aria-hidden />
            Alokasikan stok
          </SubmitButton>
        </form>
      ) : null}

      {status === "allocated" ? (
        <form
          action={formAction}
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            if (!confirm(`Jadikan ${number} sebagai SO? Alokasi stok dilepas ke SO baru.`))
              e.preventDefault();
          }}
        >
          {hidden("convert")}
          <p className="text-sm text-muted">
            SO baru langsung dikonfirmasi (limit kredit dicek). DP membayar invoice SO itu.
          </p>
          {canOverrideCredit ? (
            <Field
              label="Alasan jika melebihi limit kredit"
              field="overrideReason"
              state={state}
              optional
            >
              <textarea
                id="overrideReason"
                name="overrideReason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="form-input"
              />
            </Field>
          ) : null}
          <SubmitButton pendingText="Memproses…">
            <ArrowRightLeft aria-hidden />
            Jadikan SO
          </SubmitButton>
        </form>
      ) : null}

      {status === "draft" || status === "confirmed" || status === "allocated" ? (
        <form
          action={formAction}
          className="border-t border-border pt-4"
          onSubmit={(e) => {
            const dpNote =
              downPayment && status !== "draft"
                ? ` DP ${downPayment} dihapus dari pembayaran; kembalikan uangnya ke customer.`
                : "";
            if (!confirm(`Batalkan ${number}?${dpNote}`)) e.preventDefault();
          }}
        >
          {hidden("cancel")}
          <SubmitButton variant="secondary" pendingText="Membatalkan…">
            <Ban aria-hidden />
            Batalkan preorder
          </SubmitButton>
        </form>
      ) : null}

      {status === "converted" || status === "cancelled" ? (
        <p className="text-sm text-muted">
          {status === "converted" ? "Preorder sudah jadi SO." : "Preorder dibatalkan."} Tidak ada
          proses lagi.
        </p>
      ) : null}
    </section>
  );
}
