"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { receiveGoodsAction } from "@/app/actions/purchase-orders";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { formatNumber } from "@/lib/utils";

type Props = {
  purchaseOrderId: string;
  warehouse: string;
  defaultDate: string;
  minDate: string;
  lines: {
    itemId: string;
    sku: string;
    name: string;
    unit: string;
    ordered: string;
    received: string;
    outstanding: string;
  }[];
  cancelHref: string;
};

const qty = (v: string) => formatNumber(v, { maxFractionDigits: 3 });

export function GoodsReceiptForm({
  purchaseOrderId,
  warehouse,
  defaultDate,
  minDate,
  lines,
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(receiveGoodsAction, IDLE);
  const [receivedDate, setReceivedDate] = useState(defaultDate);
  const [notes, setNotes] = useState("");
  // Everything outstanding is expected by default; the warehouse lowers what didn't come.
  const [quantities, setQuantities] = useState(() => lines.map((l) => l.outstanding));

  const items = JSON.stringify(
    lines.map((l, i) => ({ itemId: l.itemId, quantity: quantities[i] })),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="purchaseOrderId" value={purchaseOrderId} />
      <input type="hidden" name="items" value={items} />

      <div className="card grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Field label="Tanggal terima" field="receivedDate" state={state}>
          <input
            id="receivedDate"
            name="receivedDate"
            type="date"
            min={minDate}
            max={defaultDate}
            value={receivedDate}
            onChange={(e) => setReceivedDate(e.target.value)}
            className="form-input"
            aria-invalid={fieldInvalid(state, "receivedDate") || undefined}
            aria-describedby="receivedDate-error"
          />
        </Field>
        <div>
          <p className="form-label">Masuk ke gudang</p>
          <p className="text-sm text-foreground">{warehouse}</p>
        </div>
      </div>

      <div className="card p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-sm font-semibold text-foreground">Barang diterima</h2>
          <FieldError state={state} name="items" />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th className="text-right">Dipesan</th>
                <th className="text-right">Sudah diterima</th>
                <th className="text-right">Sisa</th>
                <th className="w-40 text-right">Diterima sekarang</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => (
                <tr key={line.itemId}>
                  <td>
                    <span className="font-medium text-foreground">{line.name}</span>
                    <span className="block font-mono text-xs text-muted">{line.sku}</span>
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {qty(line.ordered)} {line.unit}
                  </td>
                  <td className="text-right whitespace-nowrap text-muted tabular-nums">
                    {qty(line.received)}
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">
                    {qty(line.outstanding)}
                  </td>
                  <td>
                    <input
                      aria-label={`Diterima ${line.name}`}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={line.outstanding}
                      step="0.001"
                      value={quantities[i]}
                      onChange={(e) =>
                        setQuantities((qs) => qs.map((q, j) => (j === i ? e.target.value : q)))
                      }
                      className="form-input text-right"
                      aria-invalid={fieldInvalid(state, `items.${i}.quantity`) || undefined}
                    />
                    <FieldError state={state} name={`items.${i}.quantity`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <Field label="Catatan" field="notes" state={state} optional>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="form-input"
            placeholder="Mis. no. surat jalan supplier, kondisi barang"
          />
        </Field>
      </div>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">Simpan penerimaan</SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
