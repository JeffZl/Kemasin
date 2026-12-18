"use client";

import { Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { createPreOrderAction, updatePreOrderAction } from "@/app/actions/pre-orders";
import { createSalesOrderAction, updateSalesOrderAction } from "@/app/actions/sales-orders";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { Field } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { calculateTotals } from "@/lib/tax";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

export type OrderLine = {
  productId: string;
  quantity: string;
  unitPrice: string;
  discount: string;
};

export type SalesOrderFormInitial = {
  customerId: string;
  warehouseId: string;
  orderDate: string;
  includeTax: boolean;
  discountAmount: string;
  notes: string;
  items: OrderLine[];
  /** Preorders only. */
  eta?: string;
  downPayment?: string;
};

type Props = {
  /** A preorder adds an ETA and a down payment; the lines and totals work the same. */
  kind?: "sales" | "preorder";
  orderId?: string;
  initial: SalesOrderFormInitial;
  customers: {
    id: string;
    code: string;
    name: string;
    creditLimit: string;
    paymentTermDays: number;
  }[];
  warehouses: { id: string; code: string; name: string }[];
  products: { id: string; sku: string; name: string; unit: string; sellingPrice: string }[];
  /** "productId:warehouseId" → available quantity (stock − reserved). */
  available: Record<string, string>;
  taxRate: number;
  cancelHref: string;
};

const EMPTY_LINE: OrderLine = { productId: "", quantity: "1", unitPrice: "", discount: "" };

const ACTIONS = {
  sales: { create: createSalesOrderAction, update: updateSalesOrderAction },
  preorder: { create: createPreOrderAction, update: updatePreOrderAction },
};

export function SalesOrderForm({
  kind = "sales",
  orderId,
  initial,
  customers,
  warehouses,
  products,
  available,
  taxRate,
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    orderId ? ACTIONS[kind].update : ACTIONS[kind].create,
    IDLE,
  );
  const [header, setHeader] = useState({
    customerId: initial.customerId,
    warehouseId: initial.warehouseId,
    orderDate: initial.orderDate,
    discountAmount: initial.discountAmount,
    notes: initial.notes,
    eta: initial.eta ?? "",
    downPayment: initial.downPayment ?? "",
  });
  const preorder = kind === "preorder";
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
  const customer = customers.find((c) => c.id === header.customerId);

  function setLine(index: number, change: Partial<OrderLine>) {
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
      valid.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discount: l.discount || 0,
      })),
      { includeTax, taxRate, discountAmount: header.discountAmount || 0 },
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
    lines.map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discount: l.discount,
    })),
  );

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {orderId ? <input type="hidden" name="id" value={orderId} /> : null}
      <input type="hidden" name="items" value={items} />

      <div className="card flex flex-col gap-4">
        <div
          className={cn(
            "grid gap-4",
            preorder
              ? "sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]"
              : "sm:grid-cols-[2fr_1fr_1fr]",
          )}
        >
          <Field label="Customer" field="customerId" state={state}>
            <select {...headerInput("customerId")}>
              <option value="">Pilih customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gudang" field="warehouseId" state={state}>
            <select {...headerInput("warehouseId")}>
              <option value="">Pilih gudang</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={preorder ? "Tanggal preorder" : "Tanggal SO"}
            field="orderDate"
            state={state}
          >
            <input {...headerInput("orderDate")} type="date" />
          </Field>
          {preorder ? (
            <Field label="Perkiraan barang ada" field="eta" state={state} optional>
              <input {...headerInput("eta")} type="date" />
            </Field>
          ) : null}
        </div>
        {customer ? (
          <p className="text-sm text-muted" data-testid="customer-terms">
            Limit kredit{" "}
            <span className="text-foreground">
              {Number(customer.creditLimit) > 0 ? formatCurrency(customer.creditLimit) : "tunai"}
            </span>
            {" · "}Termin{" "}
            <span className="text-foreground">
              {customer.paymentTermDays > 0 ? `${customer.paymentTermDays} hari` : "tunai"}
            </span>
            . Limit dicek saat {preorder ? "preorder dikonversi ke SO" : "SO dikonfirmasi"}.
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
                <th className="w-40 text-right">Harga satuan</th>
                <th className="w-36 text-right">Diskon (Rp)</th>
                <th className="text-right">Subtotal</th>
                <th className="w-px" />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, i) => {
                const product = productById.get(line.productId);
                const avail =
                  line.productId && header.warehouseId
                    ? (available[`${line.productId}:${header.warehouseId}`] ?? "0")
                    : null;
                const short =
                  avail !== null && line.quantity && Number(line.quantity) > Number(avail);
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
                            unitPrice: p?.sellingPrice ?? "",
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
                      {avail !== null ? (
                        <p
                          className={cn("mt-1 text-xs", short ? "text-warning-text" : "text-muted")}
                        >
                          {short ? (
                            <TriangleAlert className="mr-1 inline size-3" aria-hidden />
                          ) : null}
                          Tersedia {formatNumber(avail, { maxFractionDigits: 3 })} {product?.unit}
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
                    <td>
                      <input
                        aria-label={`Diskon baris ${i + 1}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={line.discount}
                        onChange={(e) => setLine(i, { discount: e.target.value })}
                        className="form-input text-right"
                        aria-invalid={fieldInvalid(state, err("discount")) || undefined}
                      />
                      <FieldError state={state} name={err("discount")} />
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
          <div className="flex items-center justify-between gap-4 text-sm">
            <label htmlFor="discountAmount" className="text-muted">
              Diskon (Rp)
            </label>
            <input
              {...headerInput("discountAmount")}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              className="form-input w-36 text-right"
            />
          </div>
          <FieldError state={state} name="discountAmount" id="discountAmount-error" />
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
          {preorder ? (
            <>
              <div className="flex items-center justify-between gap-4 text-sm">
                <label htmlFor="downPayment" className="text-muted">
                  DP (Rp)
                </label>
                <input
                  {...headerInput("downPayment")}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  className="form-input w-36 text-right"
                />
              </div>
              <FieldError state={state} name="downPayment" id="downPayment-error" />
              <p className="text-xs text-muted">
                DP dicatat sebagai pembayaran saat preorder dikonfirmasi.
              </p>
            </>
          ) : null}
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

/** One line's amount (qty × price − discount), or null while the line is incomplete. */
function lineSubtotal(line: OrderLine) {
  if (!line.productId || !line.quantity || line.unitPrice === "") return null;
  try {
    return calculateTotals(
      [{ quantity: line.quantity, unitPrice: line.unitPrice, discount: line.discount || 0 }],
      { includeTax: false, taxRate: 0 },
    ).subtotal;
  } catch {
    return null;
  }
}
