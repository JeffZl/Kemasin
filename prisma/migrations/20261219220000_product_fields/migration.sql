-- Custom product fields: an owner defines extra fields (text, number or a choice list),
-- for every product or one category. Values are kept on the product as JSON by field id.

-- CreateEnum
CREATE TYPE "ProductFieldType" AS ENUM ('text', 'number', 'choice');

-- CreateTable
CREATE TABLE "product_fields" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "ProductFieldType" NOT NULL,
    "options" TEXT[],
    "suffix" TEXT,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "categoryId" UUID,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_fields_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "products" ADD COLUMN "attributes" JSONB NOT NULL DEFAULT '{}';

-- CreateIndex
CREATE INDEX "product_fields_categoryId_idx" ON "product_fields"("categoryId");

-- AddForeignKey
ALTER TABLE "product_fields" ADD CONSTRAINT "product_fields_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Only the server (through Prisma) reads and writes product fields.
ALTER TABLE "product_fields" ENABLE ROW LEVEL SECURITY;
