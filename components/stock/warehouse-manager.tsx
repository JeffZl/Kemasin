"use client";

import { Pencil, Plus, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  createWarehouseAction,
  setWarehouseActiveAction,
  updateWarehouseAction,
} from "@/app/actions/stock";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { formatNumber } from "@/lib/utils";

type Warehouse = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  isActive: boolean;
  productCount: number;
};

type Permissions = { canCreate: boolean; canEdit: boolean; canDelete: boolean };

export function WarehouseManager({
  warehouses,
  permissions,
}: {
  warehouses: Warehouse[];
  permissions: Permissions;
}) {
  const showActions = permissions.canEdit || permissions.canDelete;
  return (
    <div className="flex flex-col gap-6">
      {permissions.canCreate ? <CreateWarehouseForm /> : null}
      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Gudang</th>
                <th>Alamat</th>
                <th className="text-right">Produk tersimpan</th>
                <th>Status</th>
                {showActions ? <th className="w-px" /> : null}
              </tr>
            </thead>
            <tbody>
              {warehouses.map((w) => (
                <WarehouseRow key={w.id} warehouse={w} permissions={permissions} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const EMPTY = { code: "", name: "", address: "" };

function CreateWarehouseForm() {
  const [state, formAction] = useActionState<ActionState, FormData>(createWarehouseAction, IDLE);
  const [values, setValues] = useState(EMPTY);
  const [shownState, setShownState] = useState(state);
  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") setValues(EMPTY);
  }
  const input = bindField(values, setValues, state);

  return (
    <form action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah gudang</h2>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr_2fr]">
        <Field label="Kode" field="code" state={state} hint="Mis. GDG-SBY.">
          <input {...input("code")} className="form-input uppercase" />
        </Field>
        <Field label="Nama gudang" field="name" state={state}>
          <input {...input("name")} />
        </Field>
        <Field label="Alamat" field="address" state={state} optional>
          <input {...input("address")} />
        </Field>
      </div>
      <div>
        <SubmitButton pendingText="Menyimpan…">
          <Plus aria-hidden />
          Tambah gudang
        </SubmitButton>
      </div>
    </form>
  );
}

function WarehouseRow({
  warehouse: w,
  permissions,
}: {
  warehouse: Warehouse;
  permissions: Permissions;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState<ActionState, FormData>(
    updateWarehouseAction,
    IDLE,
  );
  const [statusState, statusAction] = useActionState<ActionState, FormData>(
    setWarehouseActiveAction,
    IDLE,
  );
  const [values, setValues] = useState({ code: w.code, name: w.name, address: w.address ?? "" });
  const [shownState, setShownState] = useState(updateState);
  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }
  const showActions = permissions.canEdit || permissions.canDelete;

  if (editing) {
    const input = bindField(values, setValues, updateState);
    return (
      <tr>
        <td colSpan={5}>
          <form action={updateAction} className="flex flex-col gap-3 py-1" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={w.id} />
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr_2fr]">
              <Field label="Kode" field="code" inputId={`code-${w.id}`} state={updateState}>
                <input
                  {...input("code")}
                  id={`code-${w.id}`}
                  aria-describedby={`code-${w.id}-error`}
                  className="form-input uppercase"
                />
              </Field>
              <Field label="Nama gudang" field="name" inputId={`name-${w.id}`} state={updateState}>
                <input
                  {...input("name")}
                  id={`name-${w.id}`}
                  aria-describedby={`name-${w.id}-error`}
                />
              </Field>
              <Field
                label="Alamat"
                field="address"
                inputId={`address-${w.id}`}
                state={updateState}
                optional
              >
                <input
                  {...input("address")}
                  id={`address-${w.id}`}
                  aria-describedby={`address-${w.id}-error`}
                />
              </Field>
            </div>
            <div className="flex gap-2">
              <SubmitButton pendingText="Menyimpan…" className="btn-sm">
                Simpan
              </SubmitButton>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(false)}
              >
                <X aria-hidden />
                Batal
              </button>
            </div>
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td>
        <p className="font-medium text-foreground">{w.name}</p>
        <p className="font-mono text-xs text-muted">{w.code}</p>
        {statusState.status !== "idle" ? (
          <div className="mt-2">
            <FormMessage state={statusState} />
          </div>
        ) : null}
      </td>
      <td className="text-muted">{w.address ?? "-"}</td>
      <td className="text-right tabular-nums">
        <Link href={`/stok?gudang=${w.code}`} className="text-primary-text hover:underline">
          {formatNumber(w.productCount)}
        </Link>
      </td>
      <td>
        {w.isActive ? (
          <span className="badge badge-success">Aktif</span>
        ) : (
          <span className="badge badge-secondary">Nonaktif</span>
        )}
      </td>
      {showActions ? (
        <td>
          <div className="flex justify-end gap-1">
            {permissions.canEdit ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(true)}
                aria-label={`Ubah gudang ${w.code}`}
              >
                <Pencil aria-hidden />
              </button>
            ) : null}
            {permissions.canDelete ? (
              <form
                action={statusAction}
                onSubmit={(e) => {
                  if (w.isActive && !confirm(`Nonaktifkan gudang ${w.name}?`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={w.id} />
                <input type="hidden" name="active" value={String(!w.isActive)} />
                <SubmitButton variant="secondary" className="btn-sm" pendingText="…">
                  {w.isActive ? "Nonaktifkan" : "Aktifkan"}
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </td>
      ) : null}
    </tr>
  );
}
