ALTER TABLE "AdvanceReceipt"
ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "AdvanceReceipt_idempotencyKey_key"
ON "AdvanceReceipt" ("idempotencyKey")
WHERE "idempotencyKey" IS NOT NULL;

ALTER TABLE "Bill"
ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Bill_idempotencyKey_key"
ON "Bill" ("idempotencyKey")
WHERE "idempotencyKey" IS NOT NULL;
