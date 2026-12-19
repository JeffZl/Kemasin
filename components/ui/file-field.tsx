"use client";

import { FileText, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FILE_KINDS, type FileKind, MAX_UPLOAD_BYTES } from "@/lib/files";
import { shrinkImage } from "@/lib/shrink-image";
import { cn, formatNumber } from "@/lib/utils";

type Chosen = { name: string; size: number; preview: string | null };

/**
 * A file input for one upload. Photos are shrunk in the browser before the form is sent;
 * files that are still over 4 MB are refused here, and the server checks again.
 */
export function FileField({
  id,
  name,
  kind,
  invalid,
  describedBy,
  onBusyChange,
}: {
  id: string;
  name: string;
  kind: FileKind;
  invalid?: boolean;
  describedBy?: string;
  onBusyChange?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const spec = FILE_KINDS[kind];

  useEffect(
    () => () => {
      if (chosen?.preview) URL.revokeObjectURL(chosen.preview);
    },
    [chosen],
  );

  // React resets a form after its action runs, which empties the file input: forget the
  // shown file too, so the field never claims a file that won't be sent.
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const onReset = () => setChosen(null);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  function clear() {
    if (input.current) input.current.value = "";
    setChosen(null);
  }

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError("");
    const original = e.target.files?.[0];
    if (!original) return setChosen(null);
    setBusy(true);
    onBusyChange?.(true);
    try {
      const file = original.type.startsWith("image/") ? await shrinkImage(original) : original;
      if (file.size > MAX_UPLOAD_BYTES) {
        clear();
        setError(`Ukuran ${spec.label} maksimal 4 MB.`);
        return;
      }
      if (file !== original && input.current) {
        const list = new DataTransfer();
        list.items.add(file);
        input.current.files = list.files;
      }
      setChosen({
        name: file.name,
        size: file.size,
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      });
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label
        htmlFor={id}
        className={cn(
          "btn btn-secondary w-fit cursor-pointer",
          busy && "pointer-events-none opacity-60",
        )}
      >
        <Upload aria-hidden />
        {busy ? "Memproses…" : chosen ? "Ganti file" : "Pilih file"}
      </label>
      <input
        ref={input}
        id={id}
        name={name}
        type="file"
        accept={spec.types.join(",")}
        onChange={onChange}
        className="sr-only"
        aria-invalid={invalid || Boolean(error) || undefined}
        aria-describedby={describedBy}
      />
      {chosen ? (
        <div className="flex items-center gap-3 rounded-lg border border-border p-2 text-sm">
          {chosen.preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview (blob: URL)
            <img src={chosen.preview} alt="" className="size-12 rounded-md object-cover" />
          ) : (
            <FileText className="size-8 text-muted" aria-hidden />
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-foreground" data-testid="chosen-file">
              {chosen.name}
            </span>
            <span className="text-xs text-muted">
              {formatNumber(Math.ceil(chosen.size / 1024))} KB
            </span>
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={clear}
            aria-label="Batalkan file"
          >
            <X aria-hidden />
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="text-sm text-danger-text" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted">{spec.accepts}, maksimal 4 MB.</p>
      )}
    </div>
  );
}
