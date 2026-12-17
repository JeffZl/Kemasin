"use client";

import { PackageCheck, PackageX } from "lucide-react";
import { useActionState } from "react";
import { setProductActiveAction } from "@/app/actions/products";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";

export function ProductStatusAction({
  productId,
  name,
  isActive,
}: {
  productId: string;
  name: string;
  isActive: boolean;
}) {
  const [state, formAction] = useActionState(setProductActiveAction, IDLE);
  return (
    <section className="card flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-foreground">
        {isActive ? "Nonaktifkan produk" : "Aktifkan kembali"}
      </h2>
      <p className="text-sm text-muted">
        {isActive
          ? "Produk tidak bisa dipilih lagi di transaksi baru. Riwayat stok dan transaksinya tetap tersimpan."
          : "Produk bisa dipilih lagi di transaksi baru."}
      </p>
      <FormMessage state={state} />
      <form
        action={formAction}
        onSubmit={(e) => {
          if (isActive && !confirm(`Nonaktifkan produk ${name}?`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={productId} />
        <input type="hidden" name="active" value={String(!isActive)} />
        <SubmitButton variant={isActive ? "danger" : "secondary"} pendingText="Menyimpan…">
          {isActive ? <PackageX aria-hidden /> : <PackageCheck aria-hidden />}
          {isActive ? "Nonaktifkan" : "Aktifkan"}
        </SubmitButton>
      </form>
    </section>
  );
}
