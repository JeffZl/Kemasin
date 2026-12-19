import { describe, expect, it } from "vitest";
import {
  NOTIFICATION_RULES,
  crossedBelowMinimum,
  pickRecipients,
  safeHref,
  timeAgo,
} from "./notification-rules";
import { ROLE_PERMISSIONS } from "./permissions";

const profiles = [
  { id: "g1", role: "gudang" as const },
  { id: "g2", role: "gudang" as const },
  { id: "f1", role: "finance" as const },
  { id: "s1", role: "sales" as const },
  { id: "s2", role: "sales" as const },
  { id: "o1", role: "owner" as const },
];
const all = new Set(profiles.map((p) => p.role));

describe("notification recipients", () => {
  it("sends to the rule's roles but not to whoever caused it", () => {
    expect(pickRecipients(profiles, "so_confirmed", { allowedRoles: all, actorId: "g2" })).toEqual([
      "g1",
    ]);
  });

  it("adds the named person and skips empty ones", () => {
    expect(
      pickRecipients(profiles, "invoice_overdue", { people: ["s2", null], allowedRoles: all }),
    ).toEqual(["f1", "s2"]);
    expect(pickRecipients(profiles, "payment_received", { people: [], allowedRoles: all })).toEqual(
      [],
    );
  });

  it("drops roles that may not open the linked page", () => {
    const noSales = new Set(["finance", "owner"] as const);
    expect(
      pickRecipients(profiles, "invoice_overdue", { people: ["s1"], allowedRoles: noSales }),
    ).toEqual(["f1"]);
  });

  it("only targets roles that can open the page by default", () => {
    for (const [kind, rule] of Object.entries(NOTIFICATION_RULES)) {
      for (const role of rule.roles) {
        expect(ROLE_PERMISSIONS[role][rule.module], `${kind} → ${role}`).toContain("view");
      }
    }
    // The people named in rules: driver, sales.
    expect(ROLE_PERMISSIONS.driver.pengiriman).toContain("view");
    for (const kind of ["delivery_delivered", "delivery_failed", "payment_received"] as const) {
      expect(ROLE_PERMISSIONS.sales[NOTIFICATION_RULES[kind].module]).toContain("view");
    }
  });
});

describe("low stock crossing", () => {
  it("fires only when the change takes stock below the minimum", () => {
    expect(crossedBelowMinimum(25, 15, 20)).toBe(true);
    expect(crossedBelowMinimum(20, 19.5, 20)).toBe(true);
    expect(crossedBelowMinimum(18, 10, 20)).toBe(false); // already low
    expect(crossedBelowMinimum(30, 20, 20)).toBe(false); // exactly the minimum is enough
    expect(crossedBelowMinimum(5, 0, 0)).toBe(false); // no minimum set
  });
});

describe("notification display", () => {
  it("opens only pages inside the app", () => {
    expect(safeHref("/invoice/1")).toBe("/invoice/1");
    expect(safeHref("https://example.com")).toBe("/notifikasi");
    expect(safeHref("//example.com")).toBe("/notifikasi");
    expect(safeHref("/\\example.com")).toBe("/notifikasi");
  });

  it("says how long ago", () => {
    const now = new Date("2026-12-19T10:00:00+07:00");
    const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms), now);
    expect(ago(20_000)).toBe("baru saja");
    expect(ago(5 * 60_000)).toBe("5 menit lalu");
    expect(ago(3 * 3_600_000)).toBe("3 jam lalu");
    expect(ago(30 * 3_600_000)).toBe("kemarin");
    expect(ago(5 * 86_400_000)).toBe("14 Des 2026");
  });
});
