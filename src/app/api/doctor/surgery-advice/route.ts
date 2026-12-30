import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { surgeryAdviceSchema } from "@/server/validators/doctor";
import { ensureDoctorVisitEditable } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const parsed = surgeryAdviceSchema.safeParse(body.advice);
  if (!visitId || !parsed.success) return NextResponse.json({ error: "Invalid surgery advice", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try { await ensureDoctorVisitEditable(visitId, session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: 409 }); }

  const advice = await prisma.$transaction(async (tx) => {
    const existing = await tx.surgeryAdvice.findFirst({ where: { visitId, deletedAt: null } });
    const data = {
      surgeryPackageId: parsed.data.surgeryPackageId,
      eye: parsed.data.eye,
      priority: parsed.data.priority,
      notes: parsed.data.clinicalNotes,
      anaesthesiaType: parsed.data.anaesthesiaType || "LOCAL",
      payor: parsed.data.payor || "SELF",
      bedCategory: parsed.data.bedCategory || "GENERAL",
    };
    const saved = existing
      ? await tx.surgeryAdvice.update({ where: { id: existing.id }, data })
      : await tx.surgeryAdvice.create({ data: { visitId, ...data } });
    await tx.auditLog.create({ data: { actorId: session.id, action: "SURGERY_ADVICE_SAVED", entityType: "SurgeryAdvice", entityId: saved.id, after: data } });
    return saved;
  });
  return NextResponse.json({ advice });
}
