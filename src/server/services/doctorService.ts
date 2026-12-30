import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/server/auth/session";

export async function ensureDoctorVisitEditable(visitId: string, session: SessionUser) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
  });
  if (!visit || visit.deletedAt) throw new Error("VISIT_NOT_FOUND");
  if (session.role !== "ADMIN" && visit.doctorId !== session.id) throw new Error("VISIT_NOT_ASSIGNED");
  if (visit.stage !== "DOCTOR") throw new Error("VISIT_NOT_IN_DOCTOR_QUEUE");
  if (visit.consultationStatus === "SIGNED" || visit.signedAt) throw new Error("CONSULTATION_LOCKED");
  return visit;
}

export function mapDoctorEye(eye: "RE" | "LE" | "BE" | "NA") {
  if (eye === "NA") return "NA";
  return eye;
}

export async function findAllergyConflicts(visitId: string, medicineIds: string[]) {
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      optometryExamination: { include: { allergies: true } },
    },
  });
  if (!visit) return [];

  const activeNames = await prisma.medicine.findMany({
    where: { id: { in: medicineIds }, active: true, deletedAt: null },
  });

  const allergyNames = new Set<string>();
  for (const allergy of visit.optometryExamination?.allergies ?? []) {
    if (allergy.medicineSalt) allergyNames.add(normalizeSalt(allergy.medicineSalt));
  }
  if (visit.patientId) {
    const patient = await prisma.patient.findUnique({
      where: { id: visit.patientId },
      include: { allergies: { where: { deletedAt: null } } },
    });
    for (const allergy of patient?.allergies ?? []) {
      if (allergy.medicineSalt) allergyNames.add(normalizeSalt(allergy.medicineSalt));
      if (allergy.name) allergyNames.add(normalizeSalt(allergy.name));
    }
  }

  return activeNames
    .filter((medicine) => {
      const medicineName = normalizeSalt(medicine.name);
      const salt = normalizeSalt(medicine.salt || "");
      return (
        (!!salt && allergyNames.has(salt)) ||
        [...allergyNames].some((allergy) => allergy === salt || allergy === medicineName)
      );
    })
    .map((medicine) => ({
      medicineId: medicine.id,
      medicineName: medicine.name,
      medicineSalt: medicine.salt,
    }));
}

export function normalizeSalt(value: string) {
  return value.toLowerCase().replace(/\s+/g, "").replace(/[^a-z0-9%.-]/g, "");
}
