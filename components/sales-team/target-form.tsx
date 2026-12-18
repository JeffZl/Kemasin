"use client";

import { Copy, Save } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { saveTargetsAction } from "@/app/actions/sales-targets";
import { FieldError, FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import { formatCurrency } from "@/lib/utils";

type Person = {
  id: string;
  fullName: string;
  isActive: boolean;
  /** This month's target, "" when none. */
  target: string;
  /** Last month's, offered for copying. */
  previous: string;
};

export function TargetForm({
  month,
  monthLabel,
  people,
  backHref,
}: {
  month: string;
  monthLabel: string;
  people: Person[];
  backHref: string;
}) {
  const [state, formAction] = useActionState(saveTargetsAction, IDLE);
  const [values, setValues] = useState(() =>
    Object.fromEntries(people.map((p) => [p.id, p.target])),
  );
  const set = (id: string, v: string) => setValues((s) => ({ ...s, [id]: v }));
  const total = people.reduce((sum, p) => sum + (Number(values[p.id]) || 0), 0);
  const targets = JSON.stringify(people.map((p) => ({ salesId: p.id, amount: values[p.id] })));

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="targets" value={targets} />
      <FormMessage state={state} />
      <FieldError state={state} name="targets" />

      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Sales</th>
                <th className="text-right">Target bulan lalu</th>
                <th className="w-56 text-right">Target {monthLabel} (Rp)</th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="font-medium text-foreground">{p.fullName}</span>
                    {p.isActive ? null : (
                      <span className="badge badge-secondary ml-2">Nonaktif</span>
                    )}
                  </td>
                  <td className="text-right whitespace-nowrap text-muted tabular-nums">
                    {p.previous ? formatCurrency(p.previous) : "-"}
                  </td>
                  <td>
                    <input
                      aria-label={`Target ${p.fullName}`}
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1000"
                      value={values[p.id]}
                      onChange={(e) => set(p.id, e.target.value)}
                      placeholder="Tanpa target"
                      className="form-input text-right"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="font-medium text-foreground">Total tim</td>
                <td />
                <td
                  className="text-right font-medium text-foreground tabular-nums"
                  data-testid="target-total"
                >
                  {formatCurrency(total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Menyimpan…">
          <Save aria-hidden />
          Simpan target
        </SubmitButton>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() =>
            setValues((s) => Object.fromEntries(people.map((p) => [p.id, p.previous || s[p.id]])))
          }
        >
          <Copy aria-hidden />
          Salin dari bulan lalu
        </button>
        <Link href={backHref} className="btn btn-ghost">
          Kembali
        </Link>
      </div>
      <p className="text-xs text-muted">Kosongkan isian untuk menghapus target.</p>
    </form>
  );
}
