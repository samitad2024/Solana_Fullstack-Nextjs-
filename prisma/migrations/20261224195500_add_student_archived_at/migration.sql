-- AlterTable
ALTER TABLE "students" ADD COLUMN "archived_at" TIMESTAMPTZ;

-- Backfill existing archived rows from their last update timestamp
UPDATE "students"
SET "archived_at" = "updated_at"
WHERE "status" = 'ARCHIVED' AND "archived_at" IS NULL;
