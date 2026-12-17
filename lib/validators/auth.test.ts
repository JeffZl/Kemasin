import { describe, expect, it } from "vitest";
import { changePasswordSchema, loginSchema } from "./auth";

describe("loginSchema", () => {
  it("normalises the email", () => {
    const r = loginSchema.parse({ email: "  Owner@SJP.test ", password: "x" });
    expect(r.email).toBe("owner@sjp.test");
  });

  it("rejects a bad email and empty password", () => {
    const r = loginSchema.safeParse({ email: "nope", password: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(["email", "password"]);
  });
});

describe("changePasswordSchema", () => {
  it("accepts a matching password with letters and digits", () => {
    expect(
      changePasswordSchema.safeParse({ password: "rahasia123", confirmPassword: "rahasia123" })
        .success,
    ).toBe(true);
  });

  it("rejects weak or mismatched passwords", () => {
    const issues = (v: object) =>
      changePasswordSchema.safeParse(v).error?.issues.map((i) => i.message) ?? [];
    expect(issues({ password: "short1", confirmPassword: "short1" })).toContain(
      "Password minimal 8 karakter.",
    );
    expect(issues({ password: "onlyletters", confirmPassword: "onlyletters" })).toContain(
      "Password harus mengandung angka.",
    );
    expect(issues({ password: "rahasia123", confirmPassword: "rahasia124" })).toContain(
      "Konfirmasi password tidak sama.",
    );
  });
});
