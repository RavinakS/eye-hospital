import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { ensureDoctorVisitEditable } from "@/server/services/doctorService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  let session;
  try {
    session = await requireSession(["DOCTOR", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const { visitId } = await context.params;
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      patient: { include: { allergies: { where: { deletedAt: null } } } },
      doctor: { select: { id: true, name: true, email: true } },
      complaints: { include: { complaint: true } },
      optometry: true,
      optometryExamination: { include: { allergies: true } },
      diagnoses: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
      prescriptions: { include: { lines: { include: { medicine: true } } } },
      investigations: { include: { service: true }, where: { deletedAt: null } },
      surgeryAdvice: { include: { surgeryPackage: true }, where: { deletedAt: null } },
    },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (session.role !== "ADMIN" && visit.doctorId !== session.id) {
    return NextResponse.json({ error: "Visit is not assigned to this doctor" }, { status: 403 });
  }

  let locked = false;
  try {
    await ensureDoctorVisitEditable(visitId, session);
  } catch (error) {
    locked = error instanceof Error && ["CONSULTATION_LOCKED", "VISIT_NOT_IN_DOCTOR_QUEUE"].includes(error.message);
  }

  return NextResponse.json({ visit, locked, signed: visit.consultationStatus === "SIGNED" });
}
