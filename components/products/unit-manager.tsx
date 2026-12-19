"use client";

import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  createUnitAction,
  deleteUnitAction,
  setUnitActiveAction,
  updateUnitAction,
} from "@/app/actions/units";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import { cn, formatNumber } from "@/lib/utils";

type Unit = {
  id: string;
  name: string;
  allowsFraction: boolean;
  isActive: boolean;
  productCount: number;
};

export function UnitManager({
  units,
  canEdit,
  canDelete,
}: {
  units: Unit[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? <CreateUnitForm /> : null}
      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Satuan</th>
                <th>Jumlah pecahan</th>
                <th className="text-right">Produk</th>
                <th>Status</th>
                {canEdit || canDelete ? <th className="w-px" /> : null}
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <UnitRow key={u.id} unit={u} canEdit={canEdit} canDelete={canDelete} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FractionCheckbox({ id, defaultChecked }: { id: string; defaultChecked?: boolean }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-foreground">
      <input
        id={id}
        type="checkbox"
        name="allowsFraction"
        defaultChecked={defaultChecked}
        className="size-4 accent-primary-600"
      />
      Boleh pecahan (mis. 2,5)
    </label>
  );
}

function CreateUnitForm() {
  const [state, formAction] = useActionState(createUnitAction, IDLE);
  const [shownState, setShownState] = useState(state);
  // A new key remounts the form, which clears it once a unit was added.
  const [formKey, setFormKey] = useState(0);

  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") setFormKey((k) => k + 1);
  }

  return (
    <form key={formKey} action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah satuan</h2>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[16rem_1fr_auto] sm:items-center">
        <div>
          <label htmlFor="new-unit-name" className="form-label">
            Nama
          </label>
          <input
            id="new-unit-name"
            name="name"
            placeholder="mis. Liter"
            className="form-input"
            aria-invalid={fieldInvalid(state, "name") || undefined}
            aria-describedby="new-unit-name-error"
          />
          <FieldError state={state} name="name" id="new-unit-name-error" />
        </div>
        <div className="sm:mt-6">
          <FractionCheckbox id="new-unit-fraction" />
        </div>
        <SubmitButton pendingText="Menyimpan…" className="sm:mt-6">
          <Plus aria-hidden />
          Tambah
        </SubmitButton>
      </div>
    </form>
  );
}

function UnitRow({
  unit,
  canEdit,
  canDelete,
}: {
  unit: Unit;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState(updateUnitAction, IDLE);
  const [activeState, activeAction] = useActionState(setUnitActiveAction, IDLE);
  const [deleteState, deleteAction] = useActionState(deleteUnitAction, IDLE);
  const nameRef = useRef<HTMLInputElement>(null);
  const [shownState, setShownState] = useState(updateState);

  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }

  useEffect(() => {
    if (editing) nameRef.current?.focus();
  }, [editing]);

  const columns = canEdit || canDelete ? 5 : 4;

  if (editing) {
    return (
      <tr>
        <td colSpan={columns}>
          <form action={updateAction} className="flex flex-col gap-3 py-1" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={unit.id} />
            <div className="grid gap-3 sm:grid-cols-[16rem_1fr_auto] sm:items-center">
              <div>
                <input
                  ref={nameRef}
                  name="name"
                  defaultValue={unit.name}
                  aria-label="Nama satuan"
                  className="form-input"
                  aria-invalid={fieldInvalid(updateState, "name") || undefined}
                />
                <FieldError state={updateState} name="name" />
              </div>
              <FractionCheckbox
                id={`unit-fraction-${unit.id}`}
                defaultChecked={unit.allowsFraction}
              />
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
            </div>
          </form>
        </td>
      </tr>
    );
  }

  const error = [activeState, deleteState].find((s) => s.status === "error");

  return (
    <tr className={cn(!unit.isActive && "text-muted")}>
      <td>
        <p className={cn("font-medium", unit.isActive ? "text-foreground" : "text-muted")}>
          {unit.name}
        </p>
        {error?.status === "error" ? (
          <p role="alert" className="mt-1 text-xs text-danger-text">
            {error.message}
          </p>
        ) : null}
      </td>
      <td>{unit.allowsFraction ? "Boleh" : "Bilangan bulat"}</td>
      <td className="text-right tabular-nums">{formatNumber(unit.productCount)}</td>
      <td>
        <span className={cn("badge", unit.isActive ? "badge-success" : "badge-secondary")}>
          {unit.isActive ? "Aktif" : "Nonaktif"}
        </span>
      </td>
      {canEdit || canDelete ? (
        <td>
          <div className="flex justify-end gap-1">
            {canEdit ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(true)}
                  aria-label={`Ubah satuan ${unit.name}`}
                >
                  <Pencil aria-hidden />
                </button>
                <form action={activeAction}>
                  <input type="hidden" name="id" value={unit.id} />
                  <input type="hidden" name="active" value={String(!unit.isActive)} />
                  <button type="submit" className="btn btn-ghost btn-sm whitespace-nowrap">
                    {unit.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </form>
              </>
            ) : null}
            {canDelete && unit.productCount === 0 ? (
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (!confirm(`Hapus satuan ${unit.name}?`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={unit.id} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm text-danger-text"
                  aria-label={`Hapus satuan ${unit.name}`}
                >
                  <Trash2 aria-hidden />
                </button>
              </form>
            ) : null}
          </div>
        </td>
      ) : null}
    </tr>
  );
}
