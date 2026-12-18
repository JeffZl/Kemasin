"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createReturnAction } from "@/app/actions/returns";
import { FieldError, FormMessage, SubmitButton } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { CONDITION_LABELS, RETURN_CONDITIONS } from "@/lib/return-rules";
import { formatCurrency, formatNumber } from "@/lib/utils";

type Line = {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  /** Sold or received. */
  quantity: string;
  returnable: string;
  unitValue: string;
};

type Props = {
  type: "customer" | "supplier";
  sourceId: string;
  lines: Line[];
  today: string;
  cancelHref: string;
};

const qty = (v: string) => formatNumber(v, { maxFractionDigits: 3 });

export function ReturnForm({ type, sourceId, lines, today, cancelHref }: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(createReturnAction, IDLE);
  const [header, setHeader] = useState({ returnDate: today, reason: "", notes: "" });
  const [rows, setRows] = useState(() =>
    lines.map((l) => ({ productId: l.productId, quantity: "", condition: "baik" })),
  );
  const customer = type === "customer";

  const items = JSON.stringify(
    rows.map((r) => ({
      productId: r.productId,
      quantity: r.quantity,
      condition: customer ? r.condition : null,
    })),
  );
  const estimate = rows.reduce((sum, r, i) => {
    const q = Number(r.quantity);
    return Number.isFinite(q) && q > 0 ? sum + q * Number(lines[i].unitValue) : sum;
  }, 0);
  const headerInput = (field: keyof typeof header) => ({
    id: field,
    name: field,
    value: header[field],
    onChange: (e: { target: { value: string } }) =>
      setHeader((h) => ({ ...h, [field]: e.target.value })),
    className: "form-input",
    "aria-describedby": `${field}-error`,
  });

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name={customer ? "salesOrderId" : "purchaseOrderId"} value={sourceId} />
      <input type="hidden" name="items" value={items} />

      <div className="card p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-sm font-semibold text-foreground">Barang diretur</h2>
          <FieldError state={state} name="items" />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th className="text-right">{customer ? "Terjual" : "Diterima"}</th>
                <th className="text-right">Bisa diretur</th>
                <th className="w-36 text-right">Jumlah retur</th>
                {customer ? <th className="w-56">Kondisi</th> : null}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={line.productId} data-testid="return-line">
                  <td>
                    <span className="font-medium text-foreground">{line.name}</span>
                    <span className="block font-mono text-xs text-muted">{line.sku}</span>
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {qty(line.quantity)} {line.unit}
                  </td>
                  <td className="text-right whitespace-nowrap text-muted tabular-nums">
                    {qty(line.returnable)}
                  </td>
                  <td>
                    <input
                      aria-label={`Jumlah retur ${line.name}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.001"
                      max={line.returnable}
                      disabled={Number(line.returnable) <= 0}
                      value={rows[i].quantity}
                      onChange={(e) =>
                        setRows((rs) =>
                          rs.map((r, j) => (j === i ? { ...r, quantity: e.target.value } : r)),
                        )
                      }
                      className="form-input text-right"
                    />
                  </td>
                  {customer ? (
                    <td>
                      <select
                        aria-label={`Kondisi ${line.name}`}
                        value={rows[i].condition}
                        onChange={(e) =>
                          setRows((rs) =>
                            rs.map((r, j) => (j === i ? { ...r, condition: e.target.value } : r)),
                          )
                        }
                        className="form-input"
                      >
                        {RETURN_CONDITIONS.map((c) => (
                          <option key={c} value={c}>
                            {CONDITION_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-border p-4 text-sm text-muted">
          Perkiraan nilai barang:{" "}
          <span className="text-foreground tabular-nums" data-testid="return-estimate">
            {formatCurrency(estimate)}
          </span>
          {customer ? ". Diskon dan PPN SO diperhitungkan saat disimpan." : "."}
        </p>
      </div>

      <div className="card grid gap-4 sm:grid-cols-[12rem_1fr]">
        <Field label="Tanggal retur" field="returnDate" state={state}>
          <input {...headerInput("returnDate")} type="date" max={today} />
        </Field>
        <Field label="Alasan retur" field="reason" state={state}>
          <input {...headerInput("reason")} placeholder="Mis. barang sobek saat diterima" />
        </Field>
        <Field label="Catatan" field="notes" state={state} optional className="sm:col-span-2">
          <textarea {...headerInput("notes")} rows={2} />
        </Field>
      </div>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">Simpan retur</SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
