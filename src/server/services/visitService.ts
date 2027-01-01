import { prisma } from "@/lib/prisma";
import { businessDayRange } from "./dateService";

export function todayVisitDate() {
  return businessDayRange().visitDateStart;
}

export async function createVisit(patientId: string, doctorId: string, chiefComplaint?: string, complaintIds?: string[]) {
  const visitDate = todayVisitDate();

  try {
    return await prisma.$transaction(async (tx) => {
    const existing = await tx.visit.findUnique({
      where: { patientId_visitDate: { patientId, visitDate } },
    });
    if (existing) return { visit: existing, created: false };

    const token = await tx.visit.count({ where: { visitDate } }) + 1;
    const visit = await tx.visit.create({
      data: {
        patientId,
        doctorId,
        visitDate,
        tokenNumber: token,
        chiefComplaint,
        complaints: complaintIds?.length
          ? {
              create: complaintIds.map((complaintId) => ({ complaintId })),
            }
          : undefined,
      },
      include: { patient: true, complaints: { include: { complaint: true } } },
    });
    return { visit, created: true };
    }, { maxWait: 10000, timeout: 15000 });
  } catch (error: any) {
    if (error?.code === "P2002") {
      const existing = await prisma.visit.findUnique({
        where: { patientId_visitDate: { patientId, visitDate } },
      });
      if (existing) return { visit: existing, created: false };
    }
    throw error;
  }
}
