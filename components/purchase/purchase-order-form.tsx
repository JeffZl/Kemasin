"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import {
  createPurchaseOrderAction,
  updatePurchaseOrderAction,
} from "@/app/actions/purchase-orders";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { calculateTotals } from "@/lib/tax";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

export type PurchaseLine = { productId: string; quantity: string; unitPrice: string };

export type PurchaseOrderFormInitial = {
  supplierId: string;
  warehouseId: string;
  orderDate: string;
  expectedDate: string;
  includeTax: boolean;
  notes: string;
  items: PurchaseLine[];
};

type Props = {
  orderId?: string;
  initial: PurchaseOrderFormInitial;
  suppliers: { id: string; code: string; name: string; paymentTermDays: number }[];
  warehouses: { id: string; code: string; name: string }[];
  products: { id: string; sku: string; name: string; unit: string; purchasePrice: string }[];
  taxRate: number;
  cancelHref: string;
};

const EMPTY_LINE: PurchaseLine = { productId: "", quantity: "1", unitPrice: "" };

export function PurchaseOrderForm({
  orderId,
  initial,
  suppliers,
  warehouses,
  products,
  taxRate,
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    orderId ? updatePurchaseOrderAction : createPurchaseOrderAction,
    IDLE,
  );
  const [header, setHeader] = useState({
    supplierId: initial.supplierId,
    warehouseId: initial.warehouseId,
    orderDate: initial.orderDate,
    expectedDate: initial.expectedDate,
    notes: initial.notes,
  });
  const [includeTax, setIncludeTax] = useState(initial.includeTax);
  // Stable keys so React keeps each row's inputs when a row above is removed.
  const keyPrefix = useId();
  const [nextKey, setNextKey] = useState(initial.items.length + 1);
  const [lines, setLines] = useState(() =>
    (initial.items.length ? initial.items : [EMPTY_LINE]).map((l, i) => ({
      ...l,
      key: `${keyPrefix}-${i}`,
    })),
  );

  const productById = new Map(products.map((p) => [p.id, p]));
  const supplier = suppliers.find((s) => s.id === header.supplierId);

  function setLine(index: number, change: Partial<PurchaseLine>) {
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, ...change } : l)));
  }
  function addLine() {
    setLines((ls) => [...ls, { ...EMPTY_LINE, key: `${keyPrefix}-${nextKey}` }]);
    setNextKey((k) => k + 1);
  }

  let totals: ReturnType<typeof calculateTotals> | null = null;
  let totalsError: string | null = null;
  try {
    const valid = lines.filter((l) => l.productId && l.quantity && l.unitPrice !== "");
    totals = calculateTotals(
      valid.map((l) => ({ quantity: l.quantity, unitPrice: l.unitPrice })),
      { includeTax, taxRate },
    );
  } catch (error) {
    totalsError = error instanceof Error ? error.message : "Total tidak valid.";
  }

  const headerInput = (field: keyof typeof header) => ({
    id: field,
    name: field,
    value: header[field],
    onChange: (e: { target: { value: string } }) =>
      setHeader((h) => ({ ...h, [field]: e.target.value })),
    className: "form-input",
    "aria-invalid": fieldInvalid(state, field) || undefined,
    "aria-describedby": `${field}-error`,
  });

  const items = JSON.stringify(
    lines.map((l) => ({ productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice })),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {orderId ? <input type="hidden" name="id" value={orderId} /> : null}
      <input type="hidden" name="items" value={items} />

      <div className="card flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Field label="Supplier" field="supplierId" state={state}>
            <select {...headerInput("supplierId")}>
              <option value="">Pilih supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gudang tujuan" field="warehouseId" state={state}>
            <select {...headerInput("warehouseId")}>
              <option value="">Pilih gudang</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tanggal PO" field="orderDate" state={state}>
            <input {...headerInput("orderDate")} type="date" />
          </Field>
          <Field label="Perkiraan tiba" field="expectedDate" state={state} optional>
            <input {...headerInput("expectedDate")} type="date" />
          </Field>
        </div>
        {supplier ? (
          <p className="text-sm text-muted" data-testid="supplier-terms">
            Termin supplier{" "}
            <span className="text-foreground">
              {supplier.paymentTermDays > 0 ? `${supplier.paymentTermDays} hari` : "tunai"}
            </span>
            .
          </p>
        ) : null}
      </div>

      <div className="card p-0">
        <div className="flex items-center justify-between px-4 pt-4">
          <h2 className="text-sm font-semibold text-foreground">Produk</h2>
          <FieldError state={state} name="items" />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="min-w-64">Produk</th>
                <th className="w-32 text-right">Jumlah</th>
                <th className="w-40 text-right">Harga beli</th>
                <th className="text-right">Subtotal</th>
                <th className="w-px" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => {
                const product = productById.get(line.productId);
                const lineTotal = lineSubtotal(line);
                const err = (f: string) => `items.${i}.${f}`;
                return (
                  <tr key={line.key} data-testid="order-line">
                    <td>
                      <select
                        aria-label={`Produk baris ${i + 1}`}
                        value={line.productId}
                        onChange={(e) => {
                          const p = productById.get(e.target.value);
                          setLine(i, {
                            productId: e.target.value,
                            unitPrice: p?.purchasePrice ?? "",
                          });
                        }}
                        className="form-input"
                        aria-invalid={fieldInvalid(state, err("productId")) || undefined}
                      >
                        <option value="">Pilih produk</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                      <FieldError state={state} name={err("productId")} />
                      {product ? (
                        <p className="mt-1 text-xs text-muted">
                          Harga beli terakhir {formatCurrency(product.purchasePrice)} per{" "}
                          {product.unit}
                        </p>
                      ) : null}
                    </td>
                    <td>
                      <input
                        aria-label={`Jumlah baris ${i + 1}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.001"
                        value={line.quantity}
                        onChange={(e) => setLine(i, { quantity: e.target.value })}
                        className="form-input text-right"
                        aria-invalid={fieldInvalid(state, err("quantity")) || undefined}
                      />
                      <FieldError state={state} name={err("quantity")} />
                    </td>
                    <td>
                      <input
                        aria-label={`Harga baris ${i + 1}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) => setLine(i, { unitPrice: e.target.value })}
                        className="form-input text-right"
                        aria-invalid={fieldInvalid(state, err("unitPrice")) || undefined}
                      />
                      <FieldError state={state} name={err("unitPrice")} />
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {lineTotal ? formatCurrency(lineTotal.toString()) : "-"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                        disabled={lines.length === 1}
                        aria-label={`Hapus baris ${i + 1}`}
                      >
                        <Trash2 aria-hidden />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-border p-4">
          <button type="button" className="btn btn-secondary btn-sm" onClick={addLine}>
            <Plus aria-hidden />
            Tambah baris
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="card flex flex-col gap-4">
          <Field label="Catatan" field="notes" state={state} optional>
            <textarea {...headerInput("notes")} rows={4} />
          </Field>
        </div>
        <div className="card flex flex-col gap-3" data-testid="order-totals">
          <Row label="Subtotal" value={totals ? formatCurrency(totals.subtotal.toString()) : "-"} />
          <label className="flex items-center justify-between gap-4 text-sm">
            <span className="flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                name="includeTax"
                checked={includeTax}
                onChange={(e) => setIncludeTax(e.target.checked)}
                className="size-4 accent-primary-600"
              />
              PPN {formatNumber(taxRate)}%
            </span>
            <span className="tabular-nums">
              {totals ? formatCurrency(totals.taxAmount.toString()) : "-"}
            </span>
          </label>
          <div className="border-t border-border pt-3">
            <Row
              label="Total"
              value={totals ? formatCurrency(totals.total.toString()) : "-"}
              strong
            />
          </div>
          {totalsError ? <p className="text-xs text-danger-text">{totalsError}</p> : null}
        </div>
      </div>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">
          {orderId ? "Simpan perubahan" : "Simpan sebagai draft"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={cn("flex items-center justify-between gap-4", strong ? "text-base" : "text-sm")}
    >
      <span className={strong ? "font-semibold text-foreground" : "text-muted"}>{label}</span>
      <span className={cn("tabular-nums", strong && "font-semibold text-foreground")}>{value}</span>
    </div>
  );
}

/** One line's amount (qty × price), or null while the line is incomplete. */
function lineSubtotal(line: PurchaseLine) {
  if (!line.productId || !line.quantity || line.unitPrice === "") return null;
  try {
    return calculateTotals([{ quantity: line.quantity, unitPrice: line.unitPrice }], {
      includeTax: false,
      taxRate: 0,
    }).subtotal;
  } catch {
    return null;
  }
}
