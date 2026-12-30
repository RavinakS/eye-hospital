import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { ensureVisitForExamination } from "@/server/services/optometryService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  try {
    await requireSession(["OPTOMETRIST", "DOCTOR", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const { visitId } = await context.params;
  try {
    await ensureVisitForExamination(visitId);
  } catch {
    return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  }

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      complaints: { include: { complaint: true } },
      optometryExamination: { include: { allergies: true } },
      optometry: true,
    },
  });
  if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });

  const previousVisit = await prisma.visit.findFirst({
    where: {
      patientId: visit.patientId,
      id: { not: visitId },
      deletedAt: null,
    },
    orderBy: { visitDate: "desc" },
    include: {
      optometryExamination: { include: { allergies: true } },
    },
  });

  return NextResponse.json({
    visit,
    previousHistory: previousVisit?.optometryExamination ?? null,
  });
}
