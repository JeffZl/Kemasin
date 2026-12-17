"use client";

import { CircleCheck, CircleSlash } from "lucide-react";
import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { type ActionState, IDLE } from "@/lib/action-state";

type Props = {
  id: string;
  name: string;
  isActive: boolean;
  /** e.g. "produk", "customer". */
  noun: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  deactivateHelp: string;
  activateHelp: string;
};

/** Deactivate/reactivate card for master data, which is never hard-deleted. */
export function StatusAction({
  id,
  name,
  isActive,
  noun,
  action,
  deactivateHelp,
  activateHelp,
}: Props) {
  const [state, formAction] = useActionState(action, IDLE);
  return (
    <section className="card flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-foreground">
        {isActive ? `Nonaktifkan ${noun}` : "Aktifkan kembali"}
      </h2>
      <p className="text-sm text-muted">{isActive ? deactivateHelp : activateHelp}</p>
      <FormMessage state={state} />
      <form
        action={formAction}
        onSubmit={(e) => {
          if (isActive && !confirm(`Nonaktifkan ${noun} ${name}?`)) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="active" value={String(!isActive)} />
        <SubmitButton variant={isActive ? "danger" : "secondary"} pendingText="Menyimpan…">
          {isActive ? <CircleSlash aria-hidden /> : <CircleCheck aria-hidden />}
          {isActive ? "Nonaktifkan" : "Aktifkan"}
        </SubmitButton>
      </form>
    </section>
  );
}
