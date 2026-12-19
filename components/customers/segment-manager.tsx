"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  createSegmentAction,
  deleteSegmentAction,
  moveSegmentAction,
  setSegmentActiveAction,
  updateSegmentAction,
} from "@/app/actions/segments";
import { FieldError, FormMessage, SubmitButton, fieldInvalid } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import { SEGMENT_COLORS, SEGMENT_COLOR_LABELS, segmentBadge } from "@/lib/customer";
import { cn, formatNumber } from "@/lib/utils";

type Segment = {
  id: string;
  name: string;
  color: string;
  isActive: boolean;
  customerCount: number;
};

export function SegmentManager({
  segments,
  canEdit,
  canDelete,
}: {
  segments: Segment[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className="flex flex-col gap-6">
      {canEdit ? <CreateSegmentForm /> : null}
      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Segmen</th>
                <th className="text-right">Customer</th>
                <th>Status</th>
                {canEdit || canDelete ? <th className="w-px" /> : null}
              </tr>
            </thead>
            <tbody>
              {segments.map((s, i) => (
                <SegmentRow
                  key={s.id}
                  segment={s}
                  first={i === 0}
                  last={i === segments.length - 1}
                  canEdit={canEdit}
                  canDelete={canDelete}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ColorSelect({
  id,
  defaultValue = "secondary",
  invalid,
}: {
  id: string;
  defaultValue?: string;
  invalid?: boolean;
}) {
  return (
    <select
      id={id}
      name="color"
      defaultValue={defaultValue}
      className="form-input"
      aria-label="Warna label"
      aria-invalid={invalid || undefined}
    >
      {SEGMENT_COLORS.map((c) => (
        <option key={c} value={c}>
          {SEGMENT_COLOR_LABELS[c]}
        </option>
      ))}
    </select>
  );
}

function CreateSegmentForm() {
  const [state, formAction] = useActionState(createSegmentAction, IDLE);
  const [shownState, setShownState] = useState(state);
  // A new key remounts the form, which clears it once a segment was added.
  const [formKey, setFormKey] = useState(0);

  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") setFormKey((k) => k + 1);
  }

  return (
    <form key={formKey} action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah segmen</h2>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
        <div>
          <label htmlFor="new-segment-name" className="form-label">
            Nama
          </label>
          <input
            id="new-segment-name"
            name="name"
            placeholder="mis. Reseller"
            className="form-input"
            aria-invalid={fieldInvalid(state, "name") || undefined}
            aria-describedby="new-segment-name-error"
          />
          <FieldError state={state} name="name" id="new-segment-name-error" />
        </div>
        <div>
          <label htmlFor="new-segment-color" className="form-label">
            Warna label
          </label>
          <ColorSelect id="new-segment-color" invalid={fieldInvalid(state, "color")} />
        </div>
        <SubmitButton pendingText="Menyimpan…" className="sm:mt-6">
          <Plus aria-hidden />
          Tambah
        </SubmitButton>
      </div>
    </form>
  );
}

function SegmentRow({
  segment,
  first,
  last,
  canEdit,
  canDelete,
}: {
  segment: Segment;
  first: boolean;
  last: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState(updateSegmentAction, IDLE);
  const [moveState, moveAction] = useActionState(moveSegmentAction, IDLE);
  const [activeState, activeAction] = useActionState(setSegmentActiveAction, IDLE);
  const [deleteState, deleteAction] = useActionState(deleteSegmentAction, IDLE);
  const nameRef = useRef<HTMLInputElement>(null);
  const [shownState, setShownState] = useState(updateState);

  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }

  useEffect(() => {
    if (editing) nameRef.current?.focus();
  }, [editing]);

  const columns = canEdit || canDelete ? 4 : 3;

  if (editing) {
    return (
      <tr>
        <td colSpan={columns}>
          <form action={updateAction} className="flex flex-col gap-3 py-1" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={segment.id} />
            <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-start">
              <div>
                <input
                  ref={nameRef}
                  name="name"
                  defaultValue={segment.name}
                  aria-label="Nama segmen"
                  className="form-input"
                  aria-invalid={fieldInvalid(updateState, "name") || undefined}
                />
                <FieldError state={updateState} name="name" />
              </div>
              <ColorSelect id={`segment-color-${segment.id}`} defaultValue={segment.color} />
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

  const error = [moveState, activeState, deleteState].find((s) => s.status === "error");

  return (
    <tr>
      <td>
        <span
          className={cn("badge", segmentBadge(segment.color), !segment.isActive && "opacity-60")}
        >
          {segment.name}
        </span>
        {error?.status === "error" ? (
          <p role="alert" className="mt-1 text-xs text-danger-text">
            {error.message}
          </p>
        ) : null}
      </td>
      <td className="text-right tabular-nums">
        <Link href={`/customer?segmen=${segment.id}`} className="text-primary-text hover:underline">
          {formatNumber(segment.customerCount)}
        </Link>
      </td>
      <td>
        <span className={cn("badge", segment.isActive ? "badge-success" : "badge-secondary")}>
          {segment.isActive ? "Aktif" : "Nonaktif"}
        </span>
      </td>
      {canEdit || canDelete ? (
        <td>
          <div className="flex justify-end gap-1">
            {canEdit ? (
              <>
                <form action={moveAction}>
                  <input type="hidden" name="id" value={segment.id} />
                  <input type="hidden" name="direction" value="up" />
                  <button
                    type="submit"
                    disabled={first}
                    className="btn btn-ghost btn-sm"
                    aria-label={`Naikkan ${segment.name}`}
                  >
                    <ArrowUp aria-hidden />
                  </button>
                </form>
                <form action={moveAction}>
                  <input type="hidden" name="id" value={segment.id} />
                  <input type="hidden" name="direction" value="down" />
                  <button
                    type="submit"
                    disabled={last}
                    className="btn btn-ghost btn-sm"
                    aria-label={`Turunkan ${segment.name}`}
                  >
                    <ArrowDown aria-hidden />
                  </button>
                </form>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(true)}
                  aria-label={`Ubah segmen ${segment.name}`}
                >
                  <Pencil aria-hidden />
                </button>
                <form action={activeAction}>
                  <input type="hidden" name="id" value={segment.id} />
                  <input type="hidden" name="active" value={String(!segment.isActive)} />
                  <button type="submit" className="btn btn-ghost btn-sm whitespace-nowrap">
                    {segment.isActive ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                </form>
              </>
            ) : null}
            {canDelete && segment.customerCount === 0 ? (
              <form
                action={deleteAction}
                onSubmit={(e) => {
                  if (!confirm(`Hapus segmen ${segment.name}?`)) e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={segment.id} />
                <button
                  type="submit"
                  className="btn btn-ghost btn-sm text-danger-text"
                  aria-label={`Hapus segmen ${segment.name}`}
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
