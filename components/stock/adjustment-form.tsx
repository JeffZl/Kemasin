"use client";

import Decimal from "decimal.js";
import Link from "next/link";
import { useActionState, useState } from "react";
import { adjustStockAction } from "@/app/actions/stock";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { cn, formatNumber } from "@/lib/utils";

type Props = {
  products: { id: string; sku: string; name: string; unit: string }[];
  warehouses: { id: string; code: string; name: string }[];
  /** "productId:warehouseId" → recorded quantity and reserved, as strings. */
  stock: Record<string, { quantity: string; reserved: string }>;
  initialProductId?: string;
  initialWarehouseId?: string;
};

export function AdjustmentForm({
  products,
  warehouses,
  stock,
  initialProductId = "",
  initialWarehouseId = "",
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(adjustStockAction, IDLE);
  const [values, setValues] = useState({
    productId: initialProductId,
    warehouseId: initialWarehouseId || (warehouses.length === 1 ? warehouses[0].id : ""),
    countedQuantity: "",
    reason: "",
  });
  const [shownState, setShownState] = useState(state);
  if (state !== shownState) {
    setShownState(state);
    // After a successful adjustment keep product and warehouse, clear the count.
    if (state.status === "success") setValues((v) => ({ ...v, countedQuantity: "", reason: "" }));
  }
  const input = bindField(values, setValues, state);

  const product = products.find((p) => p.id === values.productId);
  const current =
    values.productId && values.warehouseId
      ? (stock[`${values.productId}:${values.warehouseId}`] ?? { quantity: "0", reserved: "0" })
      : null;
  let change: Decimal | null = null;
  try {
    if (current && values.countedQuantity !== "") {
      change = new Decimal(values.countedQuantity).minus(current.quantity);
    }
  } catch {
    change = null;
  }
  const qty = (v: Decimal.Value) => formatNumber(String(v), { maxFractionDigits: 3 });

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Produk" field="productId" state={state}>
          <select {...input("productId")}>
            <option value="">Pilih produk</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Gudang" field="warehouseId" state={state}>
          <select {...input("warehouseId")}>
            <option value="">Pilih gudang</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3" data-testid="adjustment-summary">
        <div className="rounded-lg bg-surface-muted p-3">
          <p className="text-xs text-muted">Stok tercatat</p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {current ? `${qty(current.quantity)} ${product?.unit ?? ""}` : "-"}
          </p>
          {current && new Decimal(current.reserved).gt(0) ? (
            <p className="text-xs text-muted">Dipesan: {qty(current.reserved)}</p>
          ) : null}
        </div>
        <Field label="Jumlah hasil hitung" field="countedQuantity" state={state}>
          <input
            {...input("countedQuantity")}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.001"
          />
        </Field>
        <div
          className={cn(
            "rounded-lg p-3",
            change?.isNegative()
              ? "bg-danger-soft text-danger-text"
              : change && !change.isZero()
                ? "bg-success-soft text-success-text"
                : "bg-surface-muted",
          )}
        >
          <p className="text-xs opacity-80">Perubahan</p>
          <p className="mt-0.5 font-semibold tabular-nums">
            {change
              ? `${change.isPositive() && !change.isZero() ? "+" : ""}${qty(change.toString())}`
              : "-"}
          </p>
        </div>
      </div>

      <Field
        label="Alasan"
        field="reason"
        state={state}
        hint="Mis. stock opname bulanan, barang rusak, selisih hitung."
      >
        <input {...input("reason")} />
      </Field>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">Simpan penyesuaian</SubmitButton>
        <Link href="/stok" className="btn btn-secondary">
          Kembali
        </Link>
      </div>
    </form>
  );
}
