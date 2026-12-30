ALTER TABLE "Visit"
ADD COLUMN "consultationStatus" TEXT NOT NULL DEFAULT 'DRAFT',
ADD COLUMN "signedAt" TIMESTAMP(3),
ADD COLUMN "signedById" TEXT,
ADD COLUMN "reviewDate" DATE;

ALTER TABLE "Visit"
ADD CONSTRAINT "Visit_signedById_fkey"
FOREIGN KEY ("signedById") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PrescriptionLine"
ADD COLUMN "allergyOverrideReason" TEXT,
ADD COLUMN "allergySaltSnapshot" TEXT;

ALTER TABLE "Diagnosis"
ADD COLUMN "clinicalNotes" TEXT;

ALTER TABLE "InvestigationOrder"
ADD COLUMN "clinicalNotes" TEXT,
ADD COLUMN "justification" TEXT;

ALTER TABLE "SurgeryAdvice"
ADD COLUMN "priority" TEXT NOT NULL DEFAULT 'ROUTINE';
