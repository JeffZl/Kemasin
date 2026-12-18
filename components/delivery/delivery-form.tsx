"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createDeliveryAction, updateDeliveryAction } from "@/app/actions/deliveries";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { Field, bindField } from "@/components/ui/form-field";
import { type ActionState, IDLE } from "@/lib/action-state";
import { formatDate } from "@/lib/utils";

export type DeliveryFormInitial = {
  salesOrderId: string;
  driverId: string;
  vehicleId: string;
  scheduledDate: string;
  eta: string;
  address: string;
  notes: string;
};

type Order = {
  id: string;
  number: string;
  orderDate: string;
  shipped: boolean;
  customer: string;
  address: string;
};

type Props = {
  deliveryId?: string;
  initial: DeliveryFormInitial;
  /** Orders to pick from; for an existing note, just its own order. */
  orders: Order[];
  drivers: { id: string; fullName: string }[];
  vehicles: { id: string; plateNumber: string; name: string }[];
  cancelHref: string;
};

export function DeliveryForm({
  deliveryId,
  initial,
  orders,
  drivers,
  vehicles,
  cancelHref,
}: Props) {
  const [state, formAction] = useActionState<ActionState, FormData>(
    deliveryId ? updateDeliveryAction : createDeliveryAction,
    IDLE,
  );
  const [values, setValues] = useState(initial);
  const input = bindField(values, setValues, state);
  const order = orders.find((o) => o.id === values.salesOrderId);

  function pickOrder(id: string) {
    const picked = orders.find((o) => o.id === id);
    setValues((v) => ({
      ...v,
      salesOrderId: id,
      // Fill the customer's address unless the user already typed one.
      address: v.address && v.address !== order?.address ? v.address : (picked?.address ?? ""),
    }));
  }

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      <FormMessage state={state} />
      {deliveryId ? <input type="hidden" name="id" value={deliveryId} /> : null}

      <div className="card flex flex-col gap-4">
        {deliveryId ? (
          <div>
            <p className="form-label">Sales order</p>
            <p className="text-sm text-foreground">
              <span className="font-mono">{order?.number}</span> · {order?.customer}
            </p>
          </div>
        ) : (
          <Field
            label="Sales order"
            field="salesOrderId"
            state={state}
            hint={
              order
                ? `${order.customer} · tanggal SO ${formatDate(order.orderDate)}${order.shipped ? " · kirim ulang" : ""}`
                : orders.length === 0
                  ? "Tidak ada SO yang menunggu dikirim."
                  : undefined
            }
          >
            <select {...input("salesOrderId")} onChange={(e) => pickOrder(e.target.value)}>
              <option value="">Pilih SO</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.number} · {o.customer}
                  {o.shipped ? " (kirim ulang)" : ""}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Alamat pengiriman" field="address" state={state}>
          <textarea {...input("address")} rows={2} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tanggal kirim" field="scheduledDate" state={state}>
            <input {...input("scheduledDate")} type="date" />
          </Field>
          <Field label="Perkiraan tiba" field="eta" state={state} optional hint="Waktu WIB.">
            <input {...input("eta")} type="datetime-local" />
          </Field>
          <Field
            label="Driver"
            field="driverId"
            state={state}
            optional
            hint="Wajib diisi sebelum berangkat."
          >
            <select {...input("driverId")}>
              <option value="">Belum ditentukan</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Kendaraan"
            field="vehicleId"
            state={state}
            optional
            hint="Wajib diisi sebelum berangkat."
          >
            <select {...input("vehicleId")}>
              <option value="">Belum ditentukan</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plateNumber} · {v.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Catatan" field="notes" state={state} optional>
          <textarea {...input("notes")} rows={2} />
        </Field>
      </div>

      <div className="flex gap-2">
        <SubmitButton pendingText="Menyimpan…">
          {deliveryId ? "Simpan perubahan" : "Buat surat jalan"}
        </SubmitButton>
        <Link href={cancelHref} className="btn btn-secondary">
          Batal
        </Link>
      </div>
    </form>
  );
}
