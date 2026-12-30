ALTER TABLE "VisitComplaint"
ADD COLUMN "durationValue" INTEGER,
ADD COLUMN "durationUnit" TEXT,
ADD COLUMN "eye" "EyeSite";

ALTER TABLE "Allergy"
ADD COLUMN "medicineSalt" TEXT,
ADD COLUMN "nkda" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "visitId" TEXT;

ALTER TABLE "OptometryReading"
ADD COLUMN "unaidedDistance" TEXT,
ADD COLUMN "pinholeDistance" TEXT,
ADD COLUMN "glassesDistance" TEXT,
ADD COLUMN "bcvaDistance" TEXT,
ADD COLUMN "unaidedNear" TEXT,
ADD COLUMN "pinholeNear" TEXT,
ADD COLUMN "glassesNear" TEXT,
ADD COLUMN "bcvaNear" TEXT,
ADD COLUMN "nearSph" TEXT,
ADD COLUMN "nearCyl" TEXT,
ADD COLUMN "nearAxis" INTEGER,
ADD COLUMN "nearAdd" TEXT,
ADD COLUMN "nearSphCalculated" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "OptometryExamination" (
    "id" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "ocularHistory" TEXT,
    "systemicHistory" TEXT,
    "familyHistory" TEXT,
    "familyRelationship" TEXT,
    "nkda" BOOLEAN NOT NULL DEFAULT false,
    "iopMethod" TEXT,
    "reIop" DOUBLE PRECISION,
    "leIop" DOUBLE PRECISION,
    "reCct" DOUBLE PRECISION,
    "leCct" DOUBLE PRECISION,
    "reCorrectedIop" DOUBLE PRECISION,
    "leCorrectedIop" DOUBLE PRECISION,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OptometryExamination_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OptometryExamination_visitId_key" ON "OptometryExamination"("visitId");

ALTER TABLE "OptometryExamination"
ADD CONSTRAINT "OptometryExamination_visitId_fkey"
FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "OptometryDrugAllergy" (
    "id" TEXT NOT NULL,
    "examinationId" TEXT NOT NULL,
    "medicineId" TEXT,
    "medicineName" TEXT NOT NULL,
    "medicineSalt" TEXT,
    "severity" TEXT,
    CONSTRAINT "OptometryDrugAllergy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OptometryDrugAllergy_examinationId_medicineName_key"
ON "OptometryDrugAllergy"("examinationId", "medicineName");

ALTER TABLE "OptometryDrugAllergy"
ADD CONSTRAINT "OptometryDrugAllergy_examinationId_fkey"
FOREIGN KEY ("examinationId") REFERENCES "OptometryExamination"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
