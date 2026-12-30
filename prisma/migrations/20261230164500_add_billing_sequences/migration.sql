ALTER TABLE "AdvanceReceipt"
ADD COLUMN IF NOT EXISTS "balancePaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'AVAILABLE';

ALTER TABLE "BillLine"
ADD COLUMN IF NOT EXISTS "investigationOrderId" TEXT,
ADD COLUMN IF NOT EXISTS "surgeryBookingId" TEXT,
ADD COLUMN IF NOT EXISTS "billedAt" TIMESTAMP(3);

ALTER TABLE "Payment"
ADD COLUMN IF NOT EXISTS "cardUsed" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "BillingSequence" (
  "id" TEXT NOT NULL,
  "lastNumber" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BillingSequence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdvanceSequence" (
  "id" TEXT NOT NULL,
  "lastNumber" INTEGER NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdvanceSequence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdvanceAdjustment" (
  "id" TEXT NOT NULL,
  "advanceReceiptId" TEXT NOT NULL,
  "billId" TEXT NOT NULL,
  "amountPaise" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdvanceAdjustment_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AdvanceAdjustment_advanceReceiptId_fkey') THEN
    ALTER TABLE "AdvanceAdjustment"
    ADD CONSTRAINT "AdvanceAdjustment_advanceReceiptId_fkey"
    FOREIGN KEY ("advanceReceiptId") REFERENCES "AdvanceReceipt"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AdvanceAdjustment_billId_fkey') THEN
    ALTER TABLE "AdvanceAdjustment"
    ADD CONSTRAINT "AdvanceAdjustment_billId_fkey"
    FOREIGN KEY ("billId") REFERENCES "Bill"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

INSERT INTO "BillingSequence" ("id", "lastNumber", "updatedAt")
VALUES ('OP/26-27', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "AdvanceSequence" ("id", "lastNumber", "updatedAt")
VALUES ('AR/26-27', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
ALTER TYPE "BillStatus" ADD VALUE IF NOT EXISTS 'SAVED';

