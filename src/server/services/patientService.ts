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
  const terms = value.split(/\s+/).filter(Boolean);
  const textMatches = terms.flatMap((term) => [
    { mrn: { contains: term, mode: "insensitive" as const } },
    { uhid: { contains: term, mode: "insensitive" as const } },
    { firstName: { contains: term, mode: "insensitive" as const } },
    { lastName: { contains: term, mode: "insensitive" as const } },
    { phone: { contains: term } },
  ]);
  return prisma.patient.findMany({
    where: {
      deletedAt: null,
      OR: textMatches,
    },
    take: 20,
    orderBy: { createdAt: "desc" },
  });
}
