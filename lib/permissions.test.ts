import { describe, expect, it } from "vitest";
import { ACTIONS, MODULES, ROLES, can, getViewableModules, isRole } from "./permissions";

describe("can", () => {
  it("gives owner every action on every module", () => {
    for (const m of MODULES) for (const a of ACTIONS) expect(can("owner", m, a)).toBe(true);
  });

  it("limits admin on pengaturan", () => {
    expect(can("admin", "pengaturan", "edit")).toBe(true);
    expect(can("admin", "pengaturan", "delete")).toBe(false);
  });

  it("restricts driver to dashboard and pengiriman", () => {
    expect(getViewableModules("driver")).toEqual(["dashboard", "pengiriman"]);
    expect(can("driver", "pengiriman", "edit")).toBe(true);
    expect(can("driver", "pengiriman", "delete")).toBe(false);
  });

  it("keeps sales away from purchasing and settings", () => {
    expect(can("sales", "penjualan", "create")).toBe(true);
    expect(can("sales", "pembelian")).toBe(false);
    expect(can("sales", "pengaturan")).toBe(false);
  });

  it("defaults the action to view", () => {
    expect(can("finance", "invoice")).toBe(true);
    expect(can("gudang", "invoice")).toBe(false);
  });

  it("only lets owner and admin into pengaturan", () => {
    const allowed = ROLES.filter((r) => can(r, "pengaturan"));
    expect(allowed).toEqual(["owner", "admin"]);
  });

  it("gives every role the dashboard", () => {
    for (const r of ROLES) expect(can(r, "dashboard")).toBe(true);
  });
});

describe("isRole", () => {
  it("accepts known roles only", () => {
    expect(isRole("gudang")).toBe(true);
    expect(isRole("superuser")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
