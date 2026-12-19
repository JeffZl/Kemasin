"use client";

import { ImageIcon, Trash2 } from "lucide-react";
import Image from "next/image";
import { useActionState, useState } from "react";
import { removeProductPhotoAction, setProductPhotoAction } from "@/app/actions/product-photos";
import { FileField } from "@/components/ui/file-field";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";

/** The product photo, with upload/replace/remove for users who may edit products. */
export function ProductPhoto({
  id,
  name,
  url,
  canEdit,
}: {
  id: string;
  name: string;
  url: string | null;
  canEdit: boolean;
}) {
  const [saveState, save] = useActionState(setProductPhotoAction, IDLE);
  const [removeState, remove] = useActionState(removeProductPhotoAction, IDLE);
  const [busy, setBusy] = useState(false);
  // Only the latest action's message is shown.
  const [last, setLast] = useState<"save" | "remove">("save");

  return (
    <section className="card flex flex-col gap-4" aria-label="Foto produk">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-surface-muted">
        {url ? (
          <Image
            src={url}
            alt={`Foto ${name}`}
            fill
            sizes="(min-width: 1024px) 18rem, 100vw"
            className="object-cover"
            data-testid="product-photo"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
            <ImageIcon className="size-8" aria-hidden />
            Belum ada foto
          </div>
        )}
      </div>
      {canEdit ? (
        <>
          <FormMessage state={last === "save" ? saveState : removeState} />
          {/* Remounts after each save, clearing the chosen file. */}
          <form
            action={save}
            onSubmit={() => setLast("save")}
            className="flex flex-col gap-3"
            key={url ?? "none"}
          >
            <input type="hidden" name="id" value={id} />
            <FileField id="photo" name="photo" kind="productPhoto" onBusyChange={setBusy} />
            <SubmitButton pendingText="Mengunggah…" disabled={busy}>
              {url ? "Ganti foto" : "Simpan foto"}
            </SubmitButton>
          </form>
          {url ? (
            <form action={remove} onSubmit={() => setLast("remove")}>
              <input type="hidden" name="id" value={id} />
              <SubmitButton variant="ghost" pendingText="Menghapus…" className="text-danger-text">
                <Trash2 aria-hidden />
                Hapus foto
              </SubmitButton>
            </form>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
