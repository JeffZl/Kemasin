"use client";

import { Ban, CheckCircle2 } from "lucide-react";
import { useActionState, useState } from "react";
import { returnStepAction } from "@/app/actions/returns";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";

export function ReturnActions({
  returnId,
  number,
  customer,
}: {
  returnId: string;
  number: string;
  customer: boolean;
}) {
  const [state, formAction] = useActionState(returnStepAction, IDLE);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const hidden = (step: string) => (
    <>
      <input type="hidden" name="id" value={returnId} />
      <input type="hidden" name="step" value={step} />
    </>
  );

  return (
    <section className="card flex flex-col gap-4" aria-label="Proses retur">
      <h2 className="text-sm font-semibold text-foreground">Proses</h2>
      <FormMessage state={state} />
      <form
        action={formAction}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          if (!confirm(`Proses ${number}?`)) e.preventDefault();
        }}
      >
        {hidden("complete")}
        <p className="text-sm text-muted">
          {customer
            ? "Barang kondisi baik masuk ke stok, dan nilai retur mengurangi invoice SO."
            : "Barang keluar dari stok gudang dan dikirim kembali ke supplier."}
        </p>
        <SubmitButton pendingText="Memproses…">
          <CheckCircle2 aria-hidden />
          Proses retur
        </SubmitButton>
      </form>
      <div className="border-t border-border pt-4">
        {rejecting ? (
          <form action={formAction} className="flex flex-col gap-3">
            {hidden("reject")}
            <label htmlFor="reason" className="form-label">
              Alasan penolakan <span className="font-normal text-muted">(opsional)</span>
            </label>
            <textarea
              id="reason"
              name="reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="form-input"
            />
            <div className="flex gap-2">
              <SubmitButton variant="danger" pendingText="Menyimpan…">
                Tolak retur
              </SubmitButton>
              <button type="button" className="btn btn-ghost" onClick={() => setRejecting(false)}>
                Batal
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="btn btn-secondary" onClick={() => setRejecting(true)}>
            <Ban aria-hidden />
            Tolak
          </button>
        )}
      </div>
    </section>
  );
}
