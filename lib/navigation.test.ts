import { describe, expect, it } from "vitest";
import { NAV_GROUPS, filterNavGroups, getNavItem, isActivePath } from "./navigation";
import { MODULES, getViewableModules } from "./permissions";

describe("navigation", () => {
  it("has exactly one item per module", () => {
    const modules = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.module));
    expect([...modules].sort()).toEqual([...MODULES].sort());
  });

  it("drops groups with no allowed items", () => {
    const groups = filterNavGroups(getViewableModules("driver"));
    expect(groups.map((g) => g.label)).toEqual(["Utama", "Transaksi"]);
    expect(groups[1].items.map((i) => i.module)).toEqual(["pengiriman"]);
  });

  it("finds items by module", () => {
    expect(getNavItem("sales_team").href).toBe("/sales-team");
  });

  it("matches nested paths but not prefixes of other words", () => {
    expect(isActivePath("/produk", "/produk")).toBe(true);
    expect(isActivePath("/produk/123/edit", "/produk")).toBe(true);
    expect(isActivePath("/produksi", "/produk")).toBe(false);
  });
});
