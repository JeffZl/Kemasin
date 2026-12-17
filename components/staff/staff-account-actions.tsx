"use client";

import { KeyRound, UserCheck, UserX } from "lucide-react";
import { useActionState } from "react";
import {
  resetStaffPasswordAction,
  setStaffActiveAction,
  type TemporaryPassword,
} from "@/app/actions/staff";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { type ActionState, IDLE } from "@/lib/action-state";
import { TemporaryPasswordNotice } from "./temporary-password-notice";

type Props = {
  staffId: string;
  name: string;
  isActive: boolean;
  /** null when allowed, otherwise why the action is unavailable. */
  resetBlocked: string | null;
  deactivateBlocked: string | null;
};

export function StaffAccountActions({
  staffId,
  name,
  isActive,
  resetBlocked,
  deactivateBlocked,
}: Props) {
  const [resetState, resetAction] = useActionState<ActionState<TemporaryPassword>, FormData>(
    resetStaffPasswordAction,
    IDLE,
  );
  const [activeState, activeAction] = useActionState(setStaffActiveAction, IDLE);

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="text-sm font-semibold text-foreground">Reset password</h2>
        <p className="mt-1 text-sm text-muted">
          Buat password sementara baru. {name} wajib menggantinya saat masuk berikutnya.
        </p>
        <div className="mt-3 flex flex-col gap-3">
          {resetState.status === "success" && resetState.data ? (
            <TemporaryPasswordNotice
              email={resetState.data.email}
              password={resetState.data.temporaryPassword}
            />
          ) : (
            <FormMessage state={resetState} />
          )}
          {resetBlocked ? (
            <p className="text-sm text-muted">{resetBlocked}</p>
          ) : (
            <form
              action={resetAction}
              onSubmit={(e) => {
                if (!confirm(`Buat password sementara baru untuk ${name}?`)) e.preventDefault();
              }}
            >
              <input type="hidden" name="id" value={staffId} />
              <SubmitButton variant="secondary" pendingText="Membuat…">
                <KeyRound aria-hidden />
                Reset password
              </SubmitButton>
            </form>
          )}
        </div>
      </section>

      <section className="border-t border-border pt-6">
        <h2 className="text-sm font-semibold text-foreground">
          {isActive ? "Nonaktifkan akun" : "Aktifkan kembali"}
        </h2>
        <p className="mt-1 text-sm text-muted">
          {isActive
            ? "Staff tidak bisa masuk lagi dan sesi yang sedang berjalan langsung berakhir. Data transaksinya tetap tersimpan."
            : "Staff bisa masuk lagi dengan password terakhirnya."}
        </p>
        <div className="mt-3 flex flex-col gap-3">
          <FormMessage state={activeState} />
          {isActive && deactivateBlocked ? (
            <p className="text-sm text-muted">{deactivateBlocked}</p>
          ) : (
            <form
              action={activeAction}
              onSubmit={(e) => {
                if (isActive && !confirm(`Nonaktifkan akun ${name}?`)) e.preventDefault();
              }}
            >
              <input type="hidden" name="id" value={staffId} />
              <input type="hidden" name="active" value={String(!isActive)} />
              <SubmitButton variant={isActive ? "danger" : "secondary"} pendingText="Menyimpan…">
                {isActive ? <UserX aria-hidden /> : <UserCheck aria-hidden />}
                {isActive ? "Nonaktifkan" : "Aktifkan"}
              </SubmitButton>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
