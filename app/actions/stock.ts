"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import { notifyLowStock } from "@/lib/notifications";
import { assertQuantitiesFitUnits } from "@/lib/units";
import { runAction } from "@/lib/run-action";
import { planAdjustment } from "@/lib/stock-adjustment";
import { formatNumber } from "@/lib/utils";
import { idSchema } from "@/lib/validators/product";
import { adjustmentSchema, updateWarehouseSchema, warehouseSchema } from "@/lib/validators/stock";

function refreshStock(productId?: string) {
  revalidatePath("/stok", "layout");
  revalidatePath("/produk");
  if (productId) revalidatePath(`/produk/${productId}`);
}

/**
 * Stock opname for one product in one warehouse. The stock row is locked for the whole
 * transaction, so concurrent adjustments or sales can't interleave, and the ledger row
 * is written with the stock change (both or neither).
 */
export async function adjustStockAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = adjustmentSchema.safeParse({
    productId: formData.get("productId") ?? "",
    warehouseId: formData.get("warehouseId") ?? "",
    countedQuantity: formData.get("countedQuantity") ?? "",
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);
  const { productId, warehouseId, countedQuantity, reason } = parsed.data;

  return runAction(async () => {
    const user = await authorize("stok", "create");
    const [product, warehouse] = await Promise.all([
      db.product.findUnique({ where: { id: productId }, select: { name: true } }),
      db.warehouse.findUnique({
        where: { id: warehouseId },
        select: { code: true, isActive: true },
      }),
    ]);
    if (!product) throw new ActionError("Produk tidak ditemukan.");
    if (!warehouse?.isActive) throw new ActionError("Gudang tidak aktif.");

    const before = await db.$transaction(async (tx) => {
      const { id } = await tx.stock.upsert({
        where: { productId_warehouseId: { productId, warehouseId } },
        create: { productId, warehouseId },
        update: {},
        select: { id: true },
      });
      const [locked] = await tx.$queryRaw<{ quantity: Prisma.Decimal; reserved: Prisma.Decimal }[]>`
        SELECT "quantity", "reserved" FROM "stocks" WHERE "id" = ${id}::uuid FOR UPDATE`;
      await assertQuantitiesFitUnits(tx, [{ productId, quantity: countedQuantity }]);
      const plan = planAdjustment(locked.quantity, locked.reserved, countedQuantity);
      if (!plan.ok) throw new ActionError(plan.message);

      await tx.stock.update({ where: { id }, data: { quantity: plan.balanceAfter.toFixed() } });
      await tx.stockMovement.create({
        data: {
          productId,
          warehouseId,
          type: "adjustment",
          quantityChange: plan.change.toFixed(),
          balanceAfter: plan.balanceAfter.toFixed(),
          referenceType: "adjustment",
          note: reason,
          createdById: user.id,
        },
      });
      if (plan.change.isNegative()) {
        await notifyLowStock(tx, [{ productId, quantity: plan.change.neg() }], user.id);
      }
      return { quantity: locked.quantity, change: plan.change };
    });

    refreshStock(productId);
    const sign = before.change.isPositive() ? "+" : "";
    return {
      status: "success",
      message: `Stok ${product.name} di ${warehouse.code} disesuaikan: ${formatNumber(before.quantity, { maxFractionDigits: 3 })} → ${formatNumber(countedQuantity, { maxFractionDigits: 3 })} (${sign}${formatNumber(before.change.toNumber(), { maxFractionDigits: 3 })}).`,
    };
  });
}

// --- Warehouses ---------------------------------------------------------------

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

const CODE_TAKEN: ActionState<never> = {
  status: "error",
  message: "Periksa kembali isian formulir.",
  fieldErrors: { code: ["Kode gudang sudah dipakai."] },
};

export async function createWarehouseAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = warehouseSchema.safeParse({
    code: formData.get("code") ?? "",
    name: formData.get("name") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);

  return runAction(async () => {
    await authorize("stok", "create");
    try {
      await db.warehouse.create({ data: parsed.data });
    } catch (error) {
      if (isUniqueViolation(error)) return CODE_TAKEN;
      throw error;
    }
    refreshStock();
    return { status: "success", message: `Gudang ${parsed.data.code} ditambahkan.` };
  });
}

export async function updateWarehouseAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateWarehouseSchema.safeParse({
    id: formData.get("id"),
    code: formData.get("code") ?? "",
    name: formData.get("name") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;

  return runAction(async () => {
    await authorize("stok", "edit");
    try {
      const { count } = await db.warehouse.updateMany({ where: { id }, data });
      if (count === 0) throw new ActionError("Gudang tidak ditemukan.");
    } catch (error) {
      if (isUniqueViolation(error)) return CODE_TAKEN;
      throw error;
    }
    refreshStock();
    return { status: "success", message: "Gudang disimpan." };
  });
}

/** A warehouse can only be deactivated when empty, so no stock silently disappears. */
export async function setWarehouseActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Gudang tidak valid." };
  const active = formData.get("active") === "true";

  return runAction(async () => {
    await authorize("stok", "delete");
    if (!active) {
      const holding = await db.stock.count({
        where: { warehouseId: parsed.data.id, quantity: { not: 0 } },
      });
      if (holding > 0) {
        throw new ActionError(
          `Gudang masih menyimpan stok ${holding} produk. Pindahkan atau sesuaikan stoknya ke 0 dulu.`,
        );
      }
    }
    const { count } = await db.warehouse.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Gudang tidak ditemukan.");
    refreshStock();
    return { status: "success", message: active ? "Gudang diaktifkan." : "Gudang dinonaktifkan." };
  });
}
