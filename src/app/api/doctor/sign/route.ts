import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }

  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  if (!visitId) return NextResponse.json({ error: "visitId is required" }, { status: 400 });

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      diagnoses: { where: { deletedAt: null } },
      prescriptions: { include: { lines: { include: { medicine: true } } } },
      surgeryAdvice: { where: { deletedAt: null } },
      optometryExamination: { include: { allergies: true } },
    },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (session.role !== "ADMIN" && visit.doctorId !== session.id) return NextResponse.json({ error: "Visit is not assigned to this doctor" }, { status: 403 });
  if (visit.stage !== "DOCTOR") return NextResponse.json({ error: "Visit is not in DOCTOR stage" }, { status: 409 });
  if (visit.consultationStatus === "SIGNED" || visit.signedAt) return NextResponse.json({ error: "Consultation is already signed" }, { status: 409 });
  if (visit.diagnoses.length === 0) return NextResponse.json({ error: "At least one diagnosis is required" }, { status: 400 });
  if (!visit.reviewDate) return NextResponse.json({ error: "Follow-up or review date is required" }, { status: 400 });

  const lines = visit.prescriptions.flatMap((prescription) => prescription.lines);
  if (lines.length === 0) return NextResponse.json({ error: "At least one prescribed medicine is required" }, { status: 400 });

  const allergyNames = new Set<string>();
  for (const allergy of visit.optometryExamination?.allergies ?? []) {
    if (allergy.medicineSalt) allergyNames.add(allergy.medicineSalt.toLowerCase().replace(/\s+/g, ""));
  }
  const conflicts = lines.filter((line) => {
    if (!line.medicine.salt) return false;
    return allergyNames.has(line.medicine.salt.toLowerCase().replace(/\s+/g, ""));
  });
  const unresolved = conflicts.filter((line) => !line.allergyOverrideReason);
  if (unresolved.length) {
    return NextResponse.json({
      error: "ALLERGY_CONFLICT",
      conflicts: unresolved.map((line) => ({ medicineName: line.medicine.name, medicineSalt: line.medicine.salt })),
    }, { status: 409 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const before = {
      stage: visit.stage,
      consultationStatus: visit.consultationStatus,
      signedAt: visit.signedAt,
    };
    const stage = visit.surgeryAdvice.length > 0 ? "COUNSELOR" : "BILLING";
    const updated = await tx.visit.update({
      where: { id: visitId },
      data: {
        stage,
        consultationStatus: "SIGNED",
        signedAt: new Date(),
        signedById: session.id,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: "CONSULTATION_SIGNED",
        entityType: "Visit",
        entityId: visitId,
        before,
        after: { stage, consultationStatus: "SIGNED", signedById: session.id, signedAt: new Date().toISOString() },
      },
    });
    return updated;
  });
  return NextResponse.json({ visit: result, signed: true, nextStage: result.stage });
}
