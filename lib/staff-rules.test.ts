import { describe, expect, it } from "vitest";
import { assignableRoles, canManage, staffChangeError } from "./staff-rules";

const owner = { id: "o", role: "owner" as const };
const owner2 = { id: "o2", role: "owner" as const };
const admin = { id: "a", role: "admin" as const };
const sales = { id: "s", role: "sales" as const };

describe("staff rules", () => {
  it("only owners can assign the owner role", () => {
    expect(assignableRoles("owner")).toContain("owner");
    expect(assignableRoles("admin")).not.toContain("owner");
  });

  it("admins can't manage owners; owners can", () => {
    expect(canManage(admin, owner)).toBe(false);
    expect(canManage(owner, owner2)).toBe(true);
    expect(canManage(admin, sales)).toBe(true);
  });

  it("blocks self-deactivation, self reset and self role change", () => {
    expect(staffChangeError(admin, admin, "deactivate")).toMatch(/sendiri/);
    expect(staffChangeError(admin, admin, "reset-password")).toMatch(/Ganti password/);
    expect(staffChangeError(owner, owner, "role", "admin")).toMatch(/sendiri/);
    expect(staffChangeError(admin, admin, "edit")).toBeNull();
  });

  it("blocks admins from promoting to owner", () => {
    expect(staffChangeError(admin, sales, "role", "owner")).toMatch(/role tersebut/);
    expect(staffChangeError(admin, sales, "role", "gudang")).toBeNull();
    expect(staffChangeError(owner, sales, "role", "owner")).toBeNull();
  });

  it("treats an unchanged role as an ordinary edit", () => {
    expect(staffChangeError(owner, owner, "role", "owner")).toBeNull();
  });
});
