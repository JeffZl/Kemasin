-- Units become editable rows instead of a fixed list. Every existing unit gets a row
-- (only Kg allows fractions), and each product points at the row for its old unit.

-- CreateTable
CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "allowsFraction" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "units_name_key" ON "units"("name");

CREATE TEMPORARY TABLE "_unit_map" ("code" TEXT, "name" TEXT, "allowsFraction" BOOLEAN);
INSERT INTO "_unit_map" VALUES
  ('pcs', 'Pcs', false),
  ('pack', 'Pack', false),
  ('bal', 'Bal', false),
  ('roll', 'Roll', false),
  ('kg', 'Kg', true),
  ('lusin', 'Lusin', false),
  ('rim', 'Rim', false),
  ('karton', 'Karton', false);

INSERT INTO "units" ("id", "name", "allowsFraction", "updatedAt")
SELECT gen_random_uuid(), "name", "allowsFraction", CURRENT_TIMESTAMP FROM "_unit_map";

-- AlterTable: fill the new column from the old one, then drop the old one.
ALTER TABLE "products" ADD COLUMN "unitId" UUID;

UPDATE "products" p
SET "unitId" = u."id"
FROM "_unit_map" m
JOIN "units" u ON u."name" = m."name"
WHERE p."unit"::text = m."code";

ALTER TABLE "products" ALTER COLUMN "unitId" SET NOT NULL;
ALTER TABLE "products" DROP COLUMN "unit";

DROP TABLE "_unit_map";

-- DropEnum
DROP TYPE "ProductUnit";

-- CreateIndex
CREATE INDEX "products_unitId_idx" ON "products"("unitId");

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the server (through Prisma) reads and writes units.
ALTER TABLE "units" ENABLE ROW LEVEL SECURITY;
