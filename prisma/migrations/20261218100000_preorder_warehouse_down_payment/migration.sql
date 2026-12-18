-- Preorders reserve stock in one warehouse and keep a link to their down payment.

-- AlterTable: add the warehouse as nullable, give existing preorders the first active
-- warehouse (by code), then require it.
ALTER TABLE "pre_orders" ADD COLUMN "downPaymentId" UUID,
ADD COLUMN "warehouseId" UUID;

UPDATE "pre_orders"
SET "warehouseId" = (
  SELECT "id" FROM "warehouses" ORDER BY "isActive" DESC, "code" LIMIT 1
)
WHERE "warehouseId" IS NULL;

ALTER TABLE "pre_orders" ALTER COLUMN "warehouseId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "pre_orders_downPaymentId_key" ON "pre_orders"("downPaymentId");

-- AddForeignKey
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pre_orders" ADD CONSTRAINT "pre_orders_downPaymentId_fkey" FOREIGN KEY ("downPaymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
