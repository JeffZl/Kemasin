export const ROLES = [
  "owner",
  "admin",
  "gudang",
  "sales",
  "finance",
  "purchasing",
  "driver",
] as const;
export type Role = (typeof ROLES)[number];

export const MODULES = [
  "dashboard",
  "produk",
  "customer",
  "stok",
  "preorder",
  "penjualan",
  "invoice",
  "pembayaran",
  "piutang",
  "pembelian",
  "supplier",
  "pengiriman",
  "sales_team",
  "retur",
  "laporan",
  "pengaturan",
] as const;
export type Module = (typeof MODULES)[number];

export const ACTIONS = ["view", "create", "edit", "delete", "export"] as const;
export type Action = (typeof ACTIONS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  gudang: "Gudang",
  sales: "Sales",
  finance: "Finance",
  purchasing: "Purchasing",
  driver: "Driver",
};

type PermissionMap = Partial<Record<Module, readonly Action[]>>;

const ALL: readonly Action[] = ACTIONS;
const VIEW: readonly Action[] = ["view"];
const VIEW_EXPORT: readonly Action[] = ["view", "export"];
const MANAGE: readonly Action[] = ["view", "create", "edit"];
const MANAGE_EXPORT: readonly Action[] = ["view", "create", "edit", "export"];

function allModules(actions: readonly Action[]): PermissionMap {
  return Object.fromEntries(MODULES.map((m) => [m, actions]));
}

/**
 * Default permission matrix. Anything not listed is denied.
 * Phase 3 will load this into the database so owners can adjust it.
 */
export const ROLE_PERMISSIONS: Record<Role, PermissionMap> = {
  owner: allModules(ALL),

  admin: {
    ...allModules(ALL),
    pengaturan: ["view", "edit"],
  },

  gudang: {
    dashboard: VIEW,
    produk: VIEW,
    stok: MANAGE_EXPORT,
    preorder: VIEW,
    pembelian: ["view", "edit"], // goods receipt
    pengiriman: MANAGE, // prepares delivery notes
    retur: MANAGE,
  },

  sales: {
    dashboard: VIEW,
    produk: VIEW,
    customer: MANAGE,
    stok: VIEW,
    preorder: MANAGE,
    penjualan: MANAGE,
    invoice: VIEW,
    piutang: VIEW,
    pengiriman: VIEW,
    sales_team: VIEW,
    retur: ["view", "create"],
  },

  finance: {
    dashboard: VIEW,
    customer: VIEW,
    supplier: VIEW,
    penjualan: VIEW,
    pembelian: VIEW,
    invoice: ALL,
    pembayaran: ALL,
    piutang: VIEW_EXPORT,
    retur: ["view", "edit"],
    laporan: VIEW_EXPORT,
  },

  purchasing: {
    dashboard: VIEW,
    produk: MANAGE,
    supplier: ALL,
    stok: VIEW,
    preorder: VIEW,
    pembelian: ALL,
    retur: MANAGE,
    laporan: VIEW,
  },

  driver: {
    dashboard: VIEW,
    pengiriman: ["view", "edit"],
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function can(role: Role, module: Module, action: Action = "view"): boolean {
  return ROLE_PERMISSIONS[role][module]?.includes(action) ?? false;
}

/** Modules the role may open, in the order of `MODULES`. */
export function getViewableModules(role: Role): Module[] {
  return MODULES.filter((m) => can(role, m, "view"));
}
