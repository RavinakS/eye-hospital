ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "surgeonId" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "operationType" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "anaesthesiaType" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "eye" "EyeValue";
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "bedCategory" "BedCategory";
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "payor" "Payor";
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "clinicalNotes" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "followUpDate" DATE;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "reason" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountPct" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountApproved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountApprovedById" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountApprovedAt" TIMESTAMP(3);
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountApprovalReason" TEXT;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "packageSnapshotPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "serviceSnapshotPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "subtotalSnapshotPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "discountSnapshotPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SurgeryBooking" ADD COLUMN IF NOT EXISTS "estimateSnapshotPaise" INTEGER NOT NULL DEFAULT 0;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SurgeryBooking_surgeonId_fkey') THEN
    ALTER TABLE "SurgeryBooking" ADD CONSTRAINT "SurgeryBooking_surgeonId_fkey"
    FOREIGN KEY ("surgeonId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SurgeryBooking_discountApprovedById_fkey') THEN
    ALTER TABLE "SurgeryBooking" ADD CONSTRAINT "SurgeryBooking_discountApprovedById_fkey"
    FOREIGN KEY ("discountApprovedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

UPDATE "SurgeryBooking"
SET "status" = 'CONFIRMED'
WHERE "status" = 'BOOKED';

ALTER TABLE "SurgeryBooking"
DROP CONSTRAINT IF EXISTS "SurgeryBooking_theatreId_date_slot_key";

DROP INDEX IF EXISTS "SurgeryBooking_theatreId_date_slot_key";

CREATE UNIQUE INDEX IF NOT EXISTS "SurgeryBooking_active_confirmed_slot_key"
ON "SurgeryBooking" ("theatreId", "date", "slot")
WHERE "status" = 'CONFIRMED' AND "deletedAt" IS NULL;
