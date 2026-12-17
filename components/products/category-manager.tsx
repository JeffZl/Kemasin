"use client";

import { Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
} from "@/app/actions/products";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import { formatNumber } from "@/lib/utils";

type Category = { id: string; name: string; description: string | null; productCount: number };

export function CategoryManager({
  categories,
  canEdit,
  canDelete,
}: {
  categories: Category[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? <CreateCategoryForm /> : null}
      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Kategori</th>
                <th className="text-right">Produk</th>
                {canEdit || canDelete ? <th className="w-px" /> : null}
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <CategoryRow key={c.id} category={c} canEdit={canEdit} canDelete={canDelete} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function CreateCategoryForm() {
  const [state, formAction] = useActionState(createCategoryAction, IDLE);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [shownState, setShownState] = useState(state);

  // Clear the inputs once a category was added.
  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") {
      setName("");
      setDescription("");
    }
  }

  return (
    <form action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah kategori</h2>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr_auto] sm:items-start">
        <div>
          <label htmlFor="new-category-name" className="form-label">
            Nama
          </label>
          <input
            id="new-category-name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="form-input"
            aria-invalid={fieldInvalid(state, "name") || undefined}
            aria-describedby="new-category-name-error"
          />
          <FieldError state={state} name="name" id="new-category-name-error" />
        </div>
        <div>
          <label htmlFor="new-category-description" className="form-label">
            Deskripsi <span className="font-normal text-muted">(opsional)</span>
          </label>
          <input
            id="new-category-description"
            name="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="form-input"
          />
          <FieldError state={state} name="description" />
        </div>
        <SubmitButton pendingText="Menyimpan…" className="sm:mt-6">
          <Plus aria-hidden />
          Tambah
        </SubmitButton>
      </div>
    </form>
  );
}

function CategoryRow({
  category,
  canEdit,
  canDelete,
}: {
  category: Category;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState(updateCategoryAction, IDLE);
  const [deleteState, deleteAction] = useActionState(deleteCategoryAction, IDLE);
  const nameRef = useRef<HTMLInputElement>(null);
  const [shownState, setShownState] = useState(updateState);

  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }

  useEffect(() => {
    if (editing) nameRef.current?.focus();
  }, [editing]);

  if (editing) {
    return (
      <tr>
        <td colSpan={3}>
          <form action={updateAction} className="flex flex-col gap-3 py-1" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={category.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr_auto] sm:items-start">
              <div>
                <input
                  ref={nameRef}
                  name="name"
                  defaultValue={category.name}
                  aria-label="Nama kategori"
                  className="form-input"
                  aria-invalid={fieldInvalid(updateState, "name") || undefined}
                />
                <FieldError state={updateState} name="name" />
              </div>
              <input
                name="description"
                defaultValue={category.description ?? ""}
                aria-label="Deskripsi kategori"
                className="form-input"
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

  return (
    <tr>
      <td>
        <p className="font-medium text-foreground">{category.name}</p>
        {category.description ? <p className="text-xs text-muted">{category.description}</p> : null}
        {deleteState.status === "error" ? (
          <p role="alert" className="mt-1 text-xs text-danger-text">
            {deleteState.message}
          </p>
        ) : null}
      </td>
      <td className="text-right tabular-nums">
        <Link
          href={`/produk?kategori=${category.id}`}
          className="text-primary-text hover:underline"
        >
          {formatNumber(category.productCount)}
        </Link>
      </td>
      {canEdit || canDelete ? (
        <td>
          <div className="flex justify-end gap-1">
            {canEdit ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(true)}
                aria-label={`Ubah kategori ${category.name}`}
              >
                <Pencil aria-hidden />
              </button>
            ) : null}
            {canDelete && category.productCount === 0 ? (
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (!confirm(`Hapus kategori ${category.name}?`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={category.id} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm text-danger-text"
                  aria-label={`Hapus kategori ${category.name}`}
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
