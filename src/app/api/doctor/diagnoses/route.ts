import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { diagnosisSchema } from "@/server/validators/doctor";
import { ensureDoctorVisitEditable, mapDoctorEye } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }

  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const parsed = diagnosisSchema.safeParse(body.diagnosis);
  if (!visitId || !parsed.success) return NextResponse.json({ error: "Invalid diagnosis", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try { await ensureDoctorVisitEditable(visitId, session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "CONSULTATION_LOCKED" ? 409 : 403 }); }

  const diagnosis = await prisma.$transaction(async (tx) => {
    const saved = await tx.diagnosis.create({
      data: {
        visitId,
        name: parsed.data.name,
        eye: mapDoctorEye(parsed.data.eye),
        clinicalNotes: parsed.data.clinicalNotes,
        primary: parsed.data.primary ?? false,
      },
    });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "DOCTOR_DIAGNOSIS_ADDED", entityType: "Diagnosis", entityId: saved.id, after: parsed.data },
    });
    return saved;
  });
  return NextResponse.json({ diagnosis }, { status: 201 });
}
