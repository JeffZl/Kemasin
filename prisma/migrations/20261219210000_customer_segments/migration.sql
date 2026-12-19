-- Customer segments become editable rows instead of a fixed list. The five existing
-- segments keep their order and badge colour, and each customer points at its row.

-- CreateTable
CREATE TABLE "customer_segments" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'secondary',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "customer_segments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customer_segments_name_key" ON "customer_segments"("name");

CREATE TEMPORARY TABLE "_segment_map" ("code" TEXT, "name" TEXT, "color" TEXT, "sortOrder" INTEGER);
INSERT INTO "_segment_map" VALUES
  ('retail', 'Retail', 'info', 1),
  ('grosir', 'Grosir', 'success', 2),
  ('industri', 'Industri', 'warning', 3),
  ('horeka', 'Horeka', 'danger', 4),
  ('lainnya', 'Lainnya', 'secondary', 5);

INSERT INTO "customer_segments" ("id", "name", "color", "sortOrder", "updatedAt")
SELECT gen_random_uuid(), "name", "color", "sortOrder", CURRENT_TIMESTAMP FROM "_segment_map";

-- AlterTable: fill the new column from the old one, then drop the old one.
ALTER TABLE "customers" ADD COLUMN "segmentId" UUID;

UPDATE "customers" c
SET "segmentId" = s."id"
FROM "_segment_map" m
JOIN "customer_segments" s ON s."name" = m."name"
WHERE c."segment"::text = m."code";

ALTER TABLE "customers" ALTER COLUMN "segmentId" SET NOT NULL;

-- DropIndex
DROP INDEX "customers_segment_idx";
ALTER TABLE "customers" DROP COLUMN "segment";

DROP TABLE "_segment_map";

-- DropEnum
DROP TYPE "CustomerSegment";

-- CreateIndex
CREATE INDEX "customers_segmentId_idx" ON "customers"("segmentId");

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "customer_segments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the server (through Prisma) reads and writes segments.
ALTER TABLE "customer_segments" ENABLE ROW LEVEL SECURITY;
