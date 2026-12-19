"use client";

import { ExternalLink, FileText, Trash2 } from "lucide-react";
import { useActionState, useState } from "react";
import { removePaymentProofAction, setPaymentProofAction } from "@/app/actions/payments";
import { FileField } from "@/components/ui/file-field";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";

/**
 * The payment's proof. Images preview inline and PDFs open in a new tab, both through
 * /pembayaran/[id]/bukti, which checks access and hands out a short-lived signed link.
 */
export function PaymentProof({
  id,
  proof,
  canEdit,
}: {
  id: string;
  /** The stored path's kind, or null without a proof. */
  proof: { pdf: boolean; version: string } | null;
  canEdit: boolean;
}) {
  const [saveState, save] = useActionState(setPaymentProofAction, IDLE);
  const [removeState, remove] = useActionState(removePaymentProofAction, IDLE);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<"save" | "remove">("save");
  // The version makes the browser load a replaced proof instead of a cached one.
  const href = proof ? `/pembayaran/${id}/bukti?v=${proof.version}` : "";

  return (
    <section className="card flex flex-col gap-3" aria-label="Bukti pembayaran">
      <h2 className="text-sm font-semibold text-foreground">Bukti pembayaran</h2>
      {proof ? (
        proof.pdf ? (
          <a
            href={href}
            target="_blank"
            rel="noopener"
            className="flex items-center gap-3 rounded-lg border border-border p-3 text-sm hover:bg-surface-hover"
            data-testid="proof-link"
          >
            <FileText className="size-8 text-muted" aria-hidden />
            <span className="flex-1 text-foreground">Bukti (PDF)</span>
            <ExternalLink className="size-4 text-muted" aria-hidden />
          </a>
        ) : (
          <a href={href} target="_blank" rel="noopener" data-testid="proof-link">
            {/* eslint-disable-next-line @next/next/no-img-element -- private file behind a redirect to a signed URL */}
            <img
              src={href}
              alt="Bukti pembayaran"
              className="max-h-80 w-full rounded-lg border border-border bg-surface-muted object-contain"
            />
          </a>
        )
      ) : (
        <p className="text-sm text-muted">Belum ada bukti.</p>
      )}
      {canEdit ? (
        <>
          <FormMessage state={last === "save" ? saveState : removeState} />
          <form
            action={save}
            onSubmit={() => setLast("save")}
            className="flex flex-col gap-3"
            key={proof?.version ?? "none"}
          >
            <input type="hidden" name="id" value={id} />
            <FileField id="proof" name="proof" kind="paymentProof" onBusyChange={setBusy} />
            <SubmitButton pendingText="Mengunggah…" disabled={busy} variant="secondary">
              {proof ? "Ganti bukti" : "Simpan bukti"}
            </SubmitButton>
          </form>
          {proof ? (
            <form action={remove} onSubmit={() => setLast("remove")}>
              <input type="hidden" name="id" value={id} />
              <SubmitButton variant="ghost" pendingText="Menghapus…" className="text-danger-text">
                <Trash2 aria-hidden />
                Hapus bukti
              </SubmitButton>
            </form>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
