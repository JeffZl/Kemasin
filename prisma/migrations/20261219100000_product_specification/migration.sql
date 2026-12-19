-- Products are no longer plastic-specific: material and thickness become one free-text
-- specification, e.g. "Bahan HDPE, tebal 15 mikron". Existing values are kept there.

-- AlterTable
ALTER TABLE "products" ADD COLUMN "specification" TEXT;

UPDATE "products"
SET "specification" = NULLIF(
  CONCAT_WS(
    ', ',
    CASE WHEN "material" IS NOT NULL AND "material" <> 'lainnya'
      THEN 'Bahan ' || UPPER("material"::text) END,
    CASE WHEN "thickness" IS NOT NULL
      THEN 'tebal ' || TRIM_SCALE("thickness")::text || ' mikron' END
  ),
  ''
);

ALTER TABLE "products" DROP COLUMN "material",
DROP COLUMN "thickness";

-- DropEnum
DROP TYPE "PlasticMaterial";
