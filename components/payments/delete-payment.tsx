"use client";

import { Trash2 } from "lucide-react";
import { useActionState } from "react";
import { deletePaymentAction } from "@/app/actions/payments";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";

export function DeletePayment({ id, number }: { id: string; number: string }) {
  const [state, formAction] = useActionState(deletePaymentAction, IDLE);
  return (
    <form
      action={formAction}
      className="card flex flex-col gap-3"
      onSubmit={(e) => {
        if (!confirm(`Hapus ${number}? Invoice yang dibayar akan kembali terbuka.`)) {
          e.preventDefault();
        }
      }}
    >
      <h2 className="text-sm font-semibold text-foreground">Hapus pembayaran</h2>
      <p className="text-sm text-muted">
        Untuk pembayaran yang salah catat. Jumlahnya dikembalikan ke sisa tagihan invoice.
      </p>
      <FormMessage state={state} />
      <input type="hidden" name="id" value={id} />
      <SubmitButton variant="danger" pendingText="Menghapus…">
        <Trash2 aria-hidden />
        Hapus pembayaran
      </SubmitButton>
    </form>
  );
}
