import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { todayVisitDate } from "@/server/services/optometryService";

export async function GET() {
  try { await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }

  const visits = await prisma.visit.findMany({
    where: { stage: "COUNSELOR", deletedAt: null, consultationStatus: "SIGNED" },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      surgeryAdvice: { include: { surgeryPackage: true }, where: { deletedAt: null } },
      surgeryBookings: { orderBy: { createdAt: "desc" }, take: 1, include: { theatre: true, surgeon: { select: { id: true, name: true } } } },
      optometryExamination: { select: { lockedAt: true, revision: true } },
    },
    orderBy: { visitDate: "desc" },
  });
  return NextResponse.json({ visits });
}
