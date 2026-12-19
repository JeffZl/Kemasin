"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  createProductFieldAction,
  deleteProductFieldAction,
  moveProductFieldAction,
  setProductFieldActiveAction,
  updateProductFieldAction,
} from "@/app/actions/product-fields";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { type ActionState, IDLE } from "@/lib/action-state";
import { FIELD_TYPE_LABELS, type ProductFieldType } from "@/lib/product-field-rules";
import { cn, formatNumber } from "@/lib/utils";

type Field = {
  id: string;
  name: string;
  type: ProductFieldType;
  options: string[];
  suffix: string | null;
  required: boolean;
  categoryId: string | null;
  categoryName: string | null;
  isActive: boolean;
  usedBy: number;
};

type Category = { id: string; name: string };

export function FieldManager({
  fields,
  categories,
  canEdit,
  canDelete,
}: {
  fields: Field[];
  categories: Category[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? <CreateFieldForm categories={categories} /> : null}
      <div className="card p-0">
        {fields.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">
            Belum ada kolom tambahan. Produk memakai kolom bawaan (ukuran, spesifikasi, dll).
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kolom</th>
                  <th>Berlaku untuk</th>
                  <th>Wajib</th>
                  <th className="text-right">Produk terisi</th>
                  <th>Status</th>
                  {canEdit || canDelete ? <th className="w-px" /> : null}
                </tr>
              </thead>
              <tbody>
                {fields.map((f, i) => (
                  <FieldRow
                    key={f.id}
                    field={f}
                    categories={categories}
                    first={i === 0}
                    last={i === fields.length - 1}
                    canEdit={canEdit}
                    canDelete={canDelete}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Inputs shared by the add and edit forms; the type is fixed after creation. */
function FieldInputs({
  idPrefix,
  categories,
  state,
  initial,
}: {
  idPrefix: string;
  categories: Category[];
  state: ActionState;
  initial?: Field;
}) {
  const [type, setType] = useState<ProductFieldType>(initial?.type ?? "text");
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor={id("name")} className="form-label">
            Nama kolom
          </label>
          <input
            id={id("name")}
            name="name"
            defaultValue={initial?.name}
            placeholder="mis. Warna"
            className="form-input"
            aria-invalid={fieldInvalid(state, "name") || undefined}
          />
          <FieldError state={state} name="name" />
        </div>
        <div>
          <label htmlFor={id("type")} className="form-label">
            Jenis isian
          </label>
          {initial ? (
            <p className="flex h-10 items-center text-sm text-foreground">
              {FIELD_TYPE_LABELS[initial.type]}
            </p>
          ) : (
            <select
              id={id("type")}
              name="type"
              value={type}
              onChange={(e) => setType(e.target.value as ProductFieldType)}
              className="form-input"
            >
              {(Object.keys(FIELD_TYPE_LABELS) as ProductFieldType[]).map((t) => (
                <option key={t} value={t}>
                  {FIELD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </div>
        <div>
          <label htmlFor={id("category")} className="form-label">
            Berlaku untuk
          </label>
          <select
            id={id("category")}
            name="categoryId"
            defaultValue={initial?.categoryId ?? ""}
            className="form-input"
          >
            <option value="">Semua kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                Kategori {c.name}
              </option>
            ))}
          </select>
          <FieldError state={state} name="categoryId" />
        </div>
      </div>
      {type === "choice" ? (
        <div>
          <label htmlFor={id("options")} className="form-label">
            Pilihan
          </label>
          <textarea
            id={id("options")}
            name="options"
            rows={3}
            defaultValue={initial?.options.join("\n")}
            placeholder={"Satu pilihan per baris, mis.\nMerah\nHijau\nBiru"}
            className="form-input h-auto py-2"
            aria-invalid={fieldInvalid(state, "options") || undefined}
          />
          <p className="mt-1.5 text-xs text-muted">
            Satu pilihan per baris (atau pisahkan dengan koma). Pilihan jadi filter di daftar
            produk.
          </p>
          <FieldError state={state} name="options" />
        </div>
      ) : null}
      {type === "number" ? (
        <div className="max-w-48">
          <label htmlFor={id("suffix")} className="form-label">
            Satuan angka <span className="font-normal text-muted">(opsional)</span>
          </label>
          <input
            id={id("suffix")}
            name="suffix"
            defaultValue={initial?.suffix ?? ""}
            placeholder="mis. kg, cm, ml"
            className="form-input"
          />
          <FieldError state={state} name="suffix" />
        </div>
      ) : null}
      <label htmlFor={id("required")} className="flex items-center gap-2 text-sm text-foreground">
        <input
          id={id("required")}
          type="checkbox"
          name="required"
          defaultChecked={initial?.required}
          className="size-4 accent-primary-600"
        />
        Wajib diisi
      </label>
    </div>
  );
}

function CreateFieldForm({ categories }: { categories: Category[] }) {
  const [state, formAction] = useActionState(createProductFieldAction, IDLE);
  const [shownState, setShownState] = useState(state);
  // A new key remounts the form, which clears it once a field was added.
  const [formKey, setFormKey] = useState(0);

  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") setFormKey((k) => k + 1);
  }

  return (
    <form key={formKey} action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah kolom</h2>
      <FormMessage state={state} />
      <FieldInputs idPrefix="new-field" categories={categories} state={state} />
      <div>
        <SubmitButton pendingText="Menyimpan…">
          <Plus aria-hidden />
          Tambah kolom
        </SubmitButton>
      </div>
    </form>
  );
}

function FieldRow({
  field,
  categories,
  first,
  last,
  canEdit,
  canDelete,
}: {
  field: Field;
  categories: Category[];
  first: boolean;
  last: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState(updateProductFieldAction, IDLE);
  const [moveState, moveAction] = useActionState(moveProductFieldAction, IDLE);
  const [activeState, activeAction] = useActionState(setProductFieldActiveAction, IDLE);
  const [deleteState, deleteAction] = useActionState(deleteProductFieldAction, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  const [shownState, setShownState] = useState(updateState);

  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }

  useEffect(() => {
    if (editing) formRef.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus();
  }, [editing]);

  const columns = canEdit || canDelete ? 6 : 5;

  if (editing) {
    return (
      <tr>
        <td colSpan={columns}>
          <form ref={formRef} action={updateAction} className="flex flex-col gap-4 py-2" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={field.id} />
            <FieldInputs
              idPrefix={`field-${field.id}`}
              categories={categories}
              state={updateState}
              initial={field}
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
          </form>
        </td>
      </tr>
    );
  }

  const error = [moveState, activeState, deleteState].find((s) => s.status === "error");
  const detail =
    field.type === "choice"
      ? field.options.join(", ")
      : field.type === "number" && field.suffix
        ? `Angka (${field.suffix})`
        : FIELD_TYPE_LABELS[field.type];

  return (
    <tr>
      <td>
        <p className={cn("font-medium", field.isActive ? "text-foreground" : "text-muted")}>
          {field.name}
        </p>
        <p className="max-w-xs truncate text-xs text-muted" title={detail}>
          {field.type === "choice" ? `Pilihan: ${detail}` : detail}
        </p>
        {error?.status === "error" ? (
          <p role="alert" className="mt-1 text-xs text-danger-text">
            {error.message}
          </p>
        ) : null}
      </td>
      <td>{field.categoryName ? `Kategori ${field.categoryName}` : "Semua kategori"}</td>
      <td>{field.required ? "Ya" : "Tidak"}</td>
      <td className="text-right tabular-nums">{formatNumber(field.usedBy)}</td>
      <td>
        <span className={cn("badge", field.isActive ? "badge-success" : "badge-secondary")}>
          {field.isActive ? "Aktif" : "Nonaktif"}
        </span>
      </td>
      {canEdit || canDelete ? (
        <td>
          <div className="flex justify-end gap-1">
            {canEdit ? (
              <>
                <form action={moveAction}>
                  <input type="hidden" name="id" value={field.id} />
                  <input type="hidden" name="direction" value="up" />
                  <button
                    type="submit"
                    disabled={first}
                    className="btn btn-ghost btn-sm"
                    aria-label={`Naikkan ${field.name}`}
                  >
                    <ArrowUp aria-hidden />
                  </button>
                </form>
                <form action={moveAction}>
                  <input type="hidden" name="id" value={field.id} />
                  <input type="hidden" name="direction" value="down" />
                  <button
                    type="submit"
                    disabled={last}
                    className="btn btn-ghost btn-sm"
                    aria-label={`Turunkan ${field.name}`}
                  >
                    <ArrowDown aria-hidden />
                  </button>
                </form>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(true)}
                  aria-label={`Ubah kolom ${field.name}`}
                >
                  <Pencil aria-hidden />
                </button>
                <form action={activeAction}>
                  <input type="hidden" name="id" value={field.id} />
                  <input type="hidden" name="active" value={String(!field.isActive)} />
                  <button type="submit" className="btn btn-ghost btn-sm whitespace-nowrap">
                    {field.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </form>
              </>
            ) : null}
            {canDelete && field.usedBy === 0 ? (
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (!confirm(`Hapus kolom ${field.name}?`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={field.id} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm text-danger-text"
                  aria-label={`Hapus kolom ${field.name}`}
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
