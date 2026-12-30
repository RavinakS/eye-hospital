import { prisma } from "@/lib/prisma";

export async function nextMrn() {
  const last = await prisma.patient.findFirst({
    where: { uhid: { startsWith: "UHID" } },
    orderBy: { createdAt: "desc" },
    select: { uhid: true },
  });
  const sequence = last ? Number(last.uhid.replace(/\D/g, "")) + 1 : 1;
  return `UHID${String(sequence).padStart(6, "0")}`;
}

export async function searchPatients(query: string) {
  const value = query.trim();
  if (!value) return [];
  return prisma.patient.findMany({
    where: {
      deletedAt: null,
      OR: [
        { mrn: { contains: value, mode: "insensitive" } },
        { uhid: { contains: value, mode: "insensitive" } },
        { firstName: { contains: value, mode: "insensitive" } },
        { lastName: { contains: value, mode: "insensitive" } },
        { phone: { contains: value } },
      ],
    },
    take: 20,
    orderBy: { createdAt: "desc" },
  });
}
