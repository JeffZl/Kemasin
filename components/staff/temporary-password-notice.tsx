"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";

export function TemporaryPasswordNotice({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(`Email: ${email}\nPassword sementara: ${password}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="rounded-lg border border-warning-text/30 bg-warning-soft p-4" role="status">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-warning-text" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-warning-text">Password sementara</p>
          <p className="mt-0.5 text-sm text-warning-text">
            Hanya ditampilkan sekali. Berikan ke staff secara langsung; mereka wajib menggantinya
            saat pertama masuk.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">Email</dt>
            <dd className="truncate font-medium text-foreground">{email}</dd>
            <dt className="text-muted">Password</dt>
            <dd
              className="font-mono font-semibold tracking-wide text-foreground"
              data-testid="temporary-password"
            >
              {password}
            </dd>
          </dl>
          <button type="button" onClick={copy} className="btn btn-secondary btn-sm mt-3">
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Disalin" : "Salin email & password"}
          </button>
        </div>
      </div>
    </div>
  );
}
