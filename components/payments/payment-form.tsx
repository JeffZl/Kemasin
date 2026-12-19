"use client";

import Decimal from "decimal.js";
import Link from "next/link";
import { useActionState, useState } from "react";
import { recordPaymentAction } from "@/app/actions/payments";
import { FileField } from "@/components/ui/file-field";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { toDateColumn } from "@/lib/dates";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  allocateOldestFirst,
  outstanding,
} from "@/lib/payment-rules";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

type Invoice = {
  id: string;
  number: string;
  customerId: string;
  issueDate: string;
  dueDate: string;
  total: string;
  paidAmount: string;
};

type Props = {
  customers: { id: string; code: string; name: string; outstanding: string }[];
  invoices: Invoice[];
  today: string;
  initial: { customerId: string; invoiceId: string };
};

/** A form amount as a Decimal, or null while it isn't a valid number yet. */
function parse(value: string): Decimal | null {
  if (!/^\d+(\.\d+)?$/.test(value.trim())) return null;
  return new Decimal(value.trim());
}

export function PaymentForm({ customers, invoices, today, initial }: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(recordPaymentAction, IDLE);
  const preset = invoices.find((i) => i.id === initial.invoiceId);
  const [busy, setBusy] = useState(false);
  const [customerId, setCustomerId] = useState(preset?.customerId ?? initial.customerId);
  const [fields, setFields] = useState({
    paymentDate: today,
    method: "transfer",
    reference: "",
    notes: "",
    amount: preset ? outstanding(preset).toString() : "",
  });
  // Paying one chosen invoice starts as a manual split onto that invoice.
  const [mode, setMode] = useState<"auto" | "manual">(preset ? "manual" : "auto");
  const [manual, setManual] = useState<Record<string, string>>(
    preset ? { [preset.id]: outstanding(preset).toString() } : {},
  );

  const customer = customers.find((c) => c.id === customerId);
  const open = invoices.filter((i) => i.customerId === customerId);
  const amount = parse(fields.amount);

  const auto = amount && mode === "auto" ? allocateOldestFirst(open, amount) : null;
  const autoById = new Map(auto?.ok ? auto.allocations.map((a) => [a.invoiceId, a.amount]) : []);
  const manualTotal = open.reduce(
    (sum, inv) => sum.plus(parse(manual[inv.id] ?? "") ?? 0),
    new Decimal(0),
  );
  const unallocated = amount ? amount.minus(manualTotal) : null;

  const input = (field: keyof typeof fields) => ({
    id: field,
    name: field,
    value: fields[field],
    onChange: (e: { target: { value: string } }) =>
      setFields((f) => ({ ...f, [field]: e.target.value })),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, field) || undefined,
    "aria-describedby": `${field}-error`,
  });

  const allocations = JSON.stringify(
    mode === "manual"
      ? open.map((inv) => ({ invoiceId: inv.id, amount: manual[inv.id] ?? "" }))
      : [],
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="allocationMode" value={mode} />
      <input type="hidden" name="allocations" value={allocations} />

      <div className="card flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
          <Field label="Customer" field="customerId" state={state}>
            <select
              id="customerId"
              name="customerId"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setManual({});
              }}
              className="form-input"
              aria-invalid={fieldInvalid(state, "customerId") || undefined}
              aria-describedby="customerId-error"
            >
              <option value="">Pilih customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal bayar" field="paymentDate" state={state}>
            <input {...input("paymentDate")} type="date" max={today} />
          </Field>
          <Field label="Metode" field="method" state={state}>
            <select {...input("method")}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Jumlah (Rp)" field="amount" state={state}>
            <div className="flex gap-2">
              <input
                {...input("amount")}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                className="form-input text-right"
              />
              {customer ? (
                <button
                  type="button"
                  className="btn btn-secondary shrink-0"
                  onClick={() => setFields((f) => ({ ...f, amount: customer.outstanding }))}
                >
                  Lunasi semua
                </button>
              ) : null}
            </div>
          </Field>
          <Field label="Referensi" field="reference" state={state} optional>
            <input {...input("reference")} placeholder="No. transfer atau no. giro" />
          </Field>
        </div>
        {customer ? (
          <p className="text-sm text-muted" data-testid="customer-outstanding">
            Total piutang{" "}
            <span className="font-medium text-foreground">
              {formatCurrency(customer.outstanding)}
            </span>{" "}
            di {open.length} invoice.
          </p>
        ) : null}
      </div>

      {customer ? (
        <div className="card p-0">
          <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-foreground">Alokasi ke invoice</h2>
            <div className="flex gap-4 text-sm" role="radiogroup" aria-label="Cara alokasi">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={mode === "auto"}
                  onChange={() => setMode("auto")}
                  className="accent-primary-600"
                />
                Otomatis (invoice terlama dulu)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={mode === "manual"}
                  onChange={() => setMode("manual")}
                  className="accent-primary-600"
                />
                Atur sendiri
              </label>
            </div>
          </div>
          <FieldError state={state} name="allocations" />
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>No. invoice</th>
                  <th>Jatuh tempo</th>
                  <th className="text-right">Sisa tagihan</th>
                  <th className="w-44 text-right">Dialokasikan</th>
                </tr>
              </thead>
              <tbody>
                {open.map((inv) => {
                  const overdue = inv.dueDate < today;
                  return (
                    <tr key={inv.id} data-testid="allocation-row">
                      <td className="font-mono text-xs whitespace-nowrap">{inv.number}</td>
                      <td
                        className={cn(
                          "whitespace-nowrap",
                          overdue ? "text-danger-text" : "text-muted",
                        )}
                      >
                        {formatDate(toDateColumn(inv.dueDate))}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {formatCurrency(outstanding(inv).toString())}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {mode === "manual" ? (
                          <input
                            aria-label={`Alokasi ${inv.number}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            value={manual[inv.id] ?? ""}
                            onChange={(e) => setManual((m) => ({ ...m, [inv.id]: e.target.value }))}
                            className="form-input text-right"
                          />
                        ) : autoById.has(inv.id) ? (
                          formatCurrency(autoById.get(inv.id)!.toString())
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p
            className={cn(
              "border-t border-border px-4 py-3 text-sm",
              (auto && !auto.ok) || (mode === "manual" && unallocated && !unallocated.isZero())
                ? "text-warning-text"
                : "text-muted",
            )}
            data-testid="allocation-summary"
          >
            {mode === "auto"
              ? auto && !auto.ok
                ? auto.message
                : "Pembayaran dibagi ke invoice dengan jatuh tempo paling awal."
              : unallocated === null
                ? "Isi jumlah pembayaran."
                : unallocated.isZero()
                  ? "Seluruh pembayaran sudah dialokasikan."
                  : unallocated.isPositive()
                    ? `Belum dialokasikan ${formatCurrency(unallocated.toString())}.`
                    : `Alokasi lebih ${formatCurrency(unallocated.neg().toString())} dari jumlah pembayaran.`}
          </p>
        </div>
      ) : null}

      <div className="card grid gap-4 sm:grid-cols-2">
        <Field label="Catatan" field="notes" state={state} optional>
          <textarea {...input("notes")} rows={3} />
        </Field>
        <div>
          <span className="form-label">
            Bukti pembayaran <span className="font-normal text-muted">(opsional)</span>
          </span>
          <FileField id="proof" name="proof" kind="paymentProof" onBusyChange={setBusy} />
        </div>
      </div>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…" disabled={busy}>
          Simpan pembayaran
        </SubmitButton>
        <Link href="/pembayaran" className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
