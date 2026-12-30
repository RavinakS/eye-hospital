import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { todayVisitDate } from "@/server/services/optometryService";

export async function GET() {
  let session;
  try {
    session = await requireSession(["DOCTOR", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const visits = await prisma.visit.findMany({
    where: {
      visitDate: todayVisitDate(),
      stage: "DOCTOR",
      deletedAt: null,
      ...(session.role === "ADMIN" ? {} : { doctorId: session.id }),
    },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      optometryExamination: { select: { lockedAt: true, revision: true } },
    },
    orderBy: { tokenNumber: "asc" },
  });
  return NextResponse.json({ visits });
}
