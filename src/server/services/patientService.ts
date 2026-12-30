import { prisma } from "@/lib/prisma";

export async function nextMrn() {
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await prisma.patient.findFirst({
      where: { uhid: { startsWith: "UHID" } },
      orderBy: { createdAt: "desc" },
      select: { uhid: true },
    });
    const sequence = last ? Number(last.uhid.replace(/\D/g, "")) + 1 : 1;
    const candidate = `UHID${String(sequence).padStart(6, "0")}`;
    const exists = await prisma.patient.findUnique({ where: { uhid: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  throw new Error("UHID_ALLOCATION_FAILED");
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
