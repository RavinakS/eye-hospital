import { prisma } from "@/lib/prisma";

export async function createVisit(patientId: string, chiefComplaint?: string, complaintIds?: string[]) {
  const visitDate = new Date();
  visitDate.setHours(0, 0, 0, 0);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.visit.findUnique({
      where: { patientId_visitDate: { patientId, visitDate } },
    });
    if (existing) return { visit: existing, created: false };

    const token = await tx.visit.count({ where: { visitDate } }) + 1;
    const visit = await tx.visit.create({
      data: {
        patientId,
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
  });
}
