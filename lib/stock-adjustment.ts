import Decimal from "decimal.js";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

export type AdjustmentPlan =
  { ok: true; change: Decimal; balanceAfter: Decimal } | { ok: false; message: string };

/**
 * Stock opname: the counted quantity replaces the recorded one. Refuses a no-op and a
 * count below what is already reserved for preorders.
 */
export function planAdjustment(current: Value, reserved: Value, counted: Value): AdjustmentPlan {
  const now = dec(current);
  const target = dec(counted);
  const held = dec(reserved);
  if (target.isNegative())
    return { ok: false, message: "Jumlah hasil hitung tidak boleh negatif." };
  if (target.eq(now))
    return { ok: false, message: "Jumlah sama dengan stok tercatat. Tidak ada yang diubah." };
  if (target.lt(held)) {
    return {
      ok: false,
      message: `Jumlah tidak boleh kurang dari stok yang sudah dipesan (${held.toString()}).`,
    };
  }
  return { ok: true, change: target.minus(now), balanceAfter: target };
}
