import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { visitCreateSchema } from "@/server/validators/visit";
import { createVisit } from "@/server/services/visitService";
import { todayVisitDate } from "@/server/services/visitService";

export async function GET() {
  try {
    await requireSession(["FRONT_OFFICE", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }
  const today = todayVisitDate();
  const visits = await prisma.visit.findMany({
    where: { visitDate: today, deletedAt: null },
    include: { patient: true, doctor: { select: { id: true, name: true } } },
    orderBy: { tokenNumber: "asc" },
  });
  return NextResponse.json({ visits });
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession(["FRONT_OFFICE", "ADMIN"]);
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 });
  }
  const parsed = visitCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid visit details", issues: parsed.error.flatten() }, { status: 400 });
  }
  const doctor = await prisma.user.findFirst({
    where: { id: parsed.data.doctorId, role: "DOCTOR", active: true, deletedAt: null },
  });
  if (!doctor) {
    return NextResponse.json({ error: "Valid doctor selection is required" }, { status: 400 });
  }
  const result = await createVisit(parsed.data.patientId, parsed.data.doctorId, parsed.data.chiefComplaint, parsed.data.complaintIds);
  const { visit, created } = result;
  await prisma.auditLog.create({
    data: {
      actorId: session.id,
      action: created ? "VISIT_CREATED" : "VISIT_REUSED",
      entityType: "Visit",
      entityId: visit.id,
      after: {
        patientId: visit.patientId,
        doctorId: parsed.data.doctorId,
        visitDate: visit.visitDate,
        tokenNumber: visit.tokenNumber,
      },
    },
  });
  return NextResponse.json({ visit, reused: !created }, { status: created ? 201 : 200 });
}
