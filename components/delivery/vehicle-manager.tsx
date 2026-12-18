"use client";

import { Pencil, Plus, X } from "lucide-react";
import { useActionState, useState } from "react";
import {
  createVehicleAction,
  setVehicleActiveAction,
  updateVehicleAction,
} from "@/app/actions/deliveries";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { formatNumber } from "@/lib/utils";

type Vehicle = {
  id: string;
  plateNumber: string;
  name: string;
  capacityKg: string | null;
  isActive: boolean;
  delivered: number;
  /** Number of the note it is out on, if any. */
  onTrip: string | null;
};

/** Adding and retiring needs pengiriman:create; editing needs pengiriman:edit. */
type Permissions = { canCreate: boolean; canEdit: boolean };

export function VehicleManager({
  vehicles,
  permissions,
}: {
  vehicles: Vehicle[];
  permissions: Permissions;
}) {
  const showActions = permissions.canEdit || permissions.canCreate;
  return (
    <div className="flex flex-col gap-6">
      {permissions.canCreate ? <CreateVehicleForm /> : null}
      <div className="card p-0">
        {vehicles.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">Belum ada kendaraan.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Kendaraan</th>
                  <th className="text-right">Kapasitas</th>
                  <th className="text-right">Pengiriman selesai</th>
                  <th>Status</th>
                  {showActions ? <th className="w-px" /> : null}
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <VehicleRow key={v.id} vehicle={v} permissions={permissions} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const EMPTY = { plateNumber: "", name: "", capacityKg: "" };

function CreateVehicleForm() {
  const [state, formAction] = useActionState<ActionState, FormData>(createVehicleAction, IDLE);
  const [values, setValues] = useState(EMPTY);
  const [shownState, setShownState] = useState(state);
  if (state !== shownState) {
    setShownState(state);
    if (state.status === "success") setValues(EMPTY);
  }
  const input = bindField(values, setValues, state);

  return (
    <form action={formAction} className="card flex flex-col gap-4" noValidate>
      <h2 className="text-sm font-semibold text-foreground">Tambah kendaraan</h2>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr_10rem]">
        <Field label="Nomor polisi" field="plateNumber" state={state} hint="Mis. B 1234 KTA.">
          <input {...input("plateNumber")} className="form-input uppercase" />
        </Field>
        <Field label="Nama / jenis" field="name" state={state}>
          <input {...input("name")} placeholder="Mis. Colt Diesel box" />
        </Field>
        <Field label="Kapasitas (kg)" field="capacityKg" state={state} optional>
          <input {...input("capacityKg")} inputMode="decimal" />
        </Field>
      </div>
      <div>
        <SubmitButton pendingText="Menyimpan…">
          <Plus aria-hidden />
          Tambah kendaraan
        </SubmitButton>
      </div>
    </form>
  );
}

function VehicleRow({ vehicle: v, permissions }: { vehicle: Vehicle; permissions: Permissions }) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction] = useActionState<ActionState, FormData>(
    updateVehicleAction,
    IDLE,
  );
  const [statusState, statusAction] = useActionState<ActionState, FormData>(
    setVehicleActiveAction,
    IDLE,
  );
  const [values, setValues] = useState({
    plateNumber: v.plateNumber,
    name: v.name,
    capacityKg: v.capacityKg ?? "",
  });
  const [shownState, setShownState] = useState(updateState);
  if (updateState !== shownState) {
    setShownState(updateState);
    if (updateState.status === "success") setEditing(false);
  }
  const showActions = permissions.canEdit || permissions.canCreate;

  if (editing) {
    const input = bindField(values, setValues, updateState);
    const ids = (field: string) => ({
      id: `${field}-${v.id}`,
      "aria-describedby": `${field}-${v.id}-error`,
    });
    return (
      <tr>
        <td colSpan={5}>
          <form action={updateAction} className="flex flex-col gap-3 py-1" noValidate>
            <FormMessage state={updateState} />
            <input type="hidden" name="id" value={v.id} />
            <div className="grid gap-3 sm:grid-cols-[12rem_1fr_10rem]">
              <Field
                label="Nomor polisi"
                field="plateNumber"
                inputId={`plateNumber-${v.id}`}
                state={updateState}
              >
                <input
                  {...input("plateNumber")}
                  {...ids("plateNumber")}
                  className="form-input uppercase"
                />
              </Field>
              <Field label="Nama / jenis" field="name" inputId={`name-${v.id}`} state={updateState}>
                <input {...input("name")} {...ids("name")} />
              </Field>
              <Field
                label="Kapasitas (kg)"
                field="capacityKg"
                inputId={`capacityKg-${v.id}`}
                state={updateState}
                optional
              >
                <input {...input("capacityKg")} {...ids("capacityKg")} inputMode="decimal" />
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
    <tr data-testid="vehicle-row">
      <td>
        <p className="font-mono font-medium text-foreground">{v.plateNumber}</p>
        <p className="text-xs text-muted">{v.name}</p>
        {statusState.status !== "idle" ? (
          <div className="mt-2">
            <FormMessage state={statusState} />
          </div>
        ) : null}
      </td>
      <td className="text-right whitespace-nowrap tabular-nums">
        {v.capacityKg ? `${formatNumber(v.capacityKg)} kg` : "-"}
      </td>
      <td className="text-right tabular-nums">{formatNumber(v.delivered)}</td>
      <td>
        {!v.isActive ? (
          <span className="badge badge-secondary">Nonaktif</span>
        ) : v.onTrip ? (
          <span className="badge badge-warning" title={v.onTrip}>
            Dalam perjalanan
          </span>
        ) : (
          <span className="badge badge-success">Tersedia</span>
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
                aria-label={`Ubah kendaraan ${v.plateNumber}`}
              >
                <Pencil aria-hidden />
              </button>
            ) : null}
            {permissions.canCreate ? (
              <form
                action={statusAction}
                onSubmit={(e) => {
                  if (v.isActive && !confirm(`Nonaktifkan kendaraan ${v.plateNumber}?`))
                    e.preventDefault();
                }}
              >
                <input type="hidden" name="id" value={v.id} />
                <input type="hidden" name="active" value={String(!v.isActive)} />
                <SubmitButton variant="secondary" className="btn-sm" pendingText="…">
                  {v.isActive ? "Nonaktifkan" : "Aktifkan"}
                </SubmitButton>
              </form>
            ) : null}
          </div>
        </td>
      ) : null}
    </tr>
  );
}
