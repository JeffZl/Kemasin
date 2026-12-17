import { describe, expect, it } from "vitest";
import { planAdjustment } from "./stock-adjustment";

describe("planAdjustment", () => {
  it("computes the signed change to reach the counted quantity", () => {
    const up = planAdjustment("10", "0", "12.5");
    expect(up.ok && [up.change.toString(), up.balanceAfter.toString()]).toEqual(["2.5", "12.5"]);
    const down = planAdjustment("10", "2", "3");
    expect(down.ok && down.change.toString()).toBe("-7");
  });

  it("refuses a no-op, a negative count and a count below reserved stock", () => {
    expect(planAdjustment("10", "0", "10")).toMatchObject({ ok: false });
    expect(planAdjustment("10", "0", "-1")).toMatchObject({ ok: false });
    expect(planAdjustment("10", "4", "3")).toEqual({
      ok: false,
      message: "Jumlah tidak boleh kurang dari stok yang sudah dipesan (4).",
    });
  });
});
