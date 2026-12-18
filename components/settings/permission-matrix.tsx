"use client";

import { RotateCcw, Save } from "lucide-react";
import { useActionState, useState } from "react";
import { savePermissionsAction } from "@/app/actions/settings";
import { FormMessage, SubmitButton } from "@/components/ui/form";
import { IDLE } from "@/lib/action-state";
import { EDITABLE_ROLES, permissionKey } from "@/lib/permission-matrix";
import {
  ACTIONS,
  type Action,
  type Module,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  type Role,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

const ACTION_LABELS: Record<Action, string> = {
  view: "Lihat",
  create: "Buat",
  edit: "Ubah",
  delete: "Hapus",
  export: "Ekspor",
};

function defaults() {
  const keys = new Set<string>();
  for (const role of EDITABLE_ROLES) {
    for (const [module, actions] of Object.entries(ROLE_PERMISSIONS[role])) {
      for (const action of actions ?? []) keys.add(permissionKey(role, module as Module, action));
    }
  }
  return keys;
}

export function PermissionMatrix({
  modules,
  granted,
}: {
  /** Modules in menu order, with their labels. */
  modules: { module: Module; label: string }[];
  /** "role:module:action" keys currently stored. */
  granted: string[];
}) {
  const [state, formAction] = useActionState(savePermissionsAction, IDLE);
  const [role, setRole] = useState<Role>("admin");
  const [keys, setKeys] = useState(() => new Set(granted));

  function toggle(module: Module, action: Action, on: boolean) {
    setKeys((prev) => {
      const next = new Set(prev);
      const key = permissionKey(role, module, action);
      if (on) {
        next.add(key);
        // Any action on a module needs seeing it.
        next.add(permissionKey(role, module, "view"));
      } else {
        next.delete(key);
        if (action === "view") {
          for (const a of ACTIONS) next.delete(permissionKey(role, module, a));
        }
      }
      return next;
    });
  }

  const count = (r: Role) => [...keys].filter((k) => k.startsWith(`${r}:`)).length;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {[...keys].map((k) => (
        <input key={k} type="hidden" name={k} value="on" />
      ))}
      <FormMessage state={state} />
      <p className="text-sm text-muted">
        Owner selalu punya semua akses. Mencentang aksi apa pun otomatis memberi akses lihat.
      </p>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Pilih role">
        {EDITABLE_ROLES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={r === role}
            onClick={() => setRole(r)}
            className={cn("btn btn-sm", r === role ? "btn-primary" : "btn-secondary")}
          >
            {ROLE_LABELS[r]}
            <span className="text-xs opacity-75">{count(r)}</span>
          </button>
        ))}
      </div>

      <div className="card p-0">
        <div className="overflow-x-auto">
          <table className="data-table" aria-label={`Hak akses ${ROLE_LABELS[role]}`}>
            <thead>
              <tr>
                <th>Modul</th>
                {ACTIONS.map((a) => (
                  <th key={a} className="text-center">
                    {ACTION_LABELS[a]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {modules.map(({ module, label }) => (
                <tr key={module}>
                  <td className="font-medium text-foreground">{label}</td>
                  {ACTIONS.map((action) => (
                    <td key={action} className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`${ROLE_LABELS[role]} ${label} ${ACTION_LABELS[action]}`}
                        checked={keys.has(permissionKey(role, module, action))}
                        onChange={(e) => toggle(module, action, e.target.checked)}
                        className="size-4 accent-primary-600"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Menyimpan…">
          <Save aria-hidden />
          Simpan hak akses
        </SubmitButton>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            if (
              confirm(
                "Kembalikan semua role ke hak akses bawaan? Belum disimpan sampai Anda klik Simpan.",
              )
            )
              setKeys(defaults());
          }}
        >
          <RotateCcw aria-hidden />
          Kembalikan ke bawaan
        </button>
      </div>
    </form>
  );
}
