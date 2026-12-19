"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { type ActionState, ActionError, validationError } from "@/lib/action-state";
import { authorize } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  ATTR_PREFIX,
  type Attributes,
  fieldsForCategory,
  mergeAttributes,
  parseAttributes,
} from "@/lib/product-field-rules";
import { runAction } from "@/lib/run-action";
import {
  type ProductInput,
  categorySchema,
  idSchema,
  productFormValues,
  productSchema,
  updateCategorySchema,
  updateProductSchema,
} from "@/lib/validators/product";

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

const SKU_TAKEN: ActionState<never> = {
  status: "error",
  message: "Periksa kembali isian formulir.",
  fieldErrors: { sku: ["SKU sudah dipakai produk lain."] },
};

/** The submitted "attr.<field id>" inputs. */
function attributeInputs(formData: FormData): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith(ATTR_PREFIX) && typeof value === "string") {
      raw[key.slice(ATTR_PREFIX.length)] = value;
    }
  }
  return raw;
}

/**
 * Checks the custom field values against the fields for the chosen category. Returns the
 * attributes to save, or the form errors.
 */
async function checkAttributes(
  categoryId: string,
  raw: Record<string, string>,
  stored: unknown = {},
): Promise<{ attributes: Attributes } | { errors: ActionState<never> }> {
  const all = await db.productField.findMany({
    select: {
      id: true,
      name: true,
      type: true,
      options: true,
      suffix: true,
      required: true,
      categoryId: true,
      isActive: true,
    },
  });
  const result = parseAttributes(fieldsForCategory(all, categoryId), raw);
  if (!result.ok) {
    return {
      errors: {
        status: "error",
        message: "Periksa kembali isian formulir.",
        fieldErrors: Object.fromEntries(
          Object.entries(result.errors).map(([id, msg]) => [`${ATTR_PREFIX}${id}`, [msg]]),
        ),
      },
    };
  }
  const inactive = new Set(all.filter((f) => !f.isActive).map((f) => f.id));
  return { attributes: mergeAttributes(stored, inactive, result.values) };
}

async function assertCategory(categoryId: string) {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });
  if (!category) throw new ActionError("Kategori tidak ditemukan. Muat ulang halaman.");
}

/** A product may keep a unit that was deactivated later, but new choices must be active. */
async function assertUnit(unitId: string, productId?: string) {
  const unit = await db.unit.findUnique({ where: { id: unitId }, select: { isActive: true } });
  if (!unit) throw new ActionError("Satuan tidak ditemukan. Muat ulang halaman.");
  if (unit.isActive) return;
  const kept = productId ? await db.product.count({ where: { id: productId, unitId } }) : 0;
  if (kept === 0) throw new ActionError("Satuan ini sudah dinonaktifkan. Pilih satuan lain.");
}

function productData(input: ProductInput) {
  return {
    sku: input.sku,
    name: input.name,
    categoryId: input.categoryId,
    unitId: input.unitId,
    size: input.size,
    specification: input.specification,
    description: input.description,
    purchasePrice: input.purchasePrice,
    sellingPrice: input.sellingPrice,
    minStock: input.minStock,
  };
}

export async function createProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = productSchema.safeParse(productFormValues(formData));
  if (!parsed.success) return validationError(parsed.error);

  let id = "";
  const result = await runAction<undefined>(async () => {
    await authorize("produk", "create");
    await assertCategory(parsed.data.categoryId);
    await assertUnit(parsed.data.unitId);
    const checked = await checkAttributes(parsed.data.categoryId, attributeInputs(formData));
    if ("errors" in checked) return checked.errors;
    try {
      ({ id } = await db.product.create({
        data: { ...productData(parsed.data), attributes: checked.attributes },
        select: { id: true },
      }));
    } catch (error) {
      if (isUniqueViolation(error)) return SKU_TAKEN;
      throw error;
    }
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/produk");
  redirect(`/produk/${id}`);
}

export async function updateProductAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateProductSchema.safeParse({
    ...productFormValues(formData),
    id: formData.get("id"),
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id } = parsed.data;

  const result = await runAction<undefined>(async () => {
    await authorize("produk", "edit");
    await assertCategory(parsed.data.categoryId);
    await assertUnit(parsed.data.unitId, id);
    const current = await db.product.findUnique({ where: { id }, select: { attributes: true } });
    if (!current) throw new ActionError("Produk tidak ditemukan.");
    const checked = await checkAttributes(
      parsed.data.categoryId,
      attributeInputs(formData),
      current.attributes,
    );
    if ("errors" in checked) return checked.errors;
    try {
      await db.product.update({
        where: { id },
        data: { ...productData(parsed.data), attributes: checked.attributes },
      });
    } catch (error) {
      if (isUniqueViolation(error)) return SKU_TAKEN;
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new ActionError("Produk tidak ditemukan.");
      }
      throw error;
    }
    return { status: "success" };
  });
  if (result.status !== "success") return result;
  revalidatePath("/produk");
  revalidatePath(`/produk/${id}`);
  redirect(`/produk/${id}`);
}

/** "Delete" for products: they stay in history but leave the choice lists. */
export async function setProductActiveAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Produk tidak valid." };
  const active = formData.get("active") === "true";

  return runAction(async () => {
    await authorize("produk", "delete");
    const { count } = await db.product.updateMany({
      where: { id: parsed.data.id },
      data: { isActive: active },
    });
    if (count === 0) throw new ActionError("Produk tidak ditemukan.");
    revalidatePath("/produk");
    revalidatePath(`/produk/${parsed.data.id}`);
    return {
      status: "success",
      message: active ? "Produk diaktifkan kembali." : "Produk dinonaktifkan.",
    };
  });
}

// --- Categories -------------------------------------------------------------

async function assertCategoryNameFree(name: string, exceptId?: string) {
  const existing = await db.category.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(exceptId && { id: { not: exceptId } }),
    },
    select: { id: true },
  });
  if (existing) throw new ActionError(`Kategori "${name}" sudah ada.`);
}

export async function createCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = categorySchema.safeParse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);

  return runAction(async () => {
    await authorize("produk", "edit");
    await assertCategoryNameFree(parsed.data.name);
    await db.category.create({ data: parsed.data });
    revalidatePath("/produk/kategori");
    return { status: "success", message: `Kategori "${parsed.data.name}" ditambahkan.` };
  });
}

export async function updateCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = updateCategorySchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
  });
  if (!parsed.success) return validationError(parsed.error);
  const { id, ...data } = parsed.data;

  return runAction(async () => {
    await authorize("produk", "edit");
    await assertCategoryNameFree(data.name, id);
    const { count } = await db.category.updateMany({ where: { id }, data });
    if (count === 0) throw new ActionError("Kategori tidak ditemukan.");
    revalidatePath("/produk/kategori");
    revalidatePath("/produk");
    return { status: "success", message: "Kategori disimpan." };
  });
}

/** Only empty categories can be deleted; products always keep a category. */
export async function deleteCategoryAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = idSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { status: "error", message: "Kategori tidak valid." };

  return runAction(async () => {
    await authorize("produk", "delete");
    const products = await db.product.count({ where: { categoryId: parsed.data.id } });
    if (products > 0) {
      throw new ActionError("Kategori masih dipakai produk. Pindahkan produknya dulu.");
    }
    const { count } = await db.category.deleteMany({ where: { id: parsed.data.id } });
    if (count === 0) throw new ActionError("Kategori tidak ditemukan.");
    revalidatePath("/produk/kategori");
    return { status: "success", message: "Kategori dihapus." };
  });
}
