import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { investigationSchema } from "@/server/validators/doctor";
import { ensureDoctorVisitEditable } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const parsed = investigationSchema.safeParse(body.order);
  if (!visitId || !parsed.success) return NextResponse.json({ error: "Invalid investigation order", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try { await ensureDoctorVisitEditable(visitId, session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: 409 }); }

  const duplicate = await prisma.investigationOrder.findFirst({
    where: { visitId, serviceId: parsed.data.serviceId, status: "ORDERED", deletedAt: null },
  });
  if (duplicate && !parsed.data.justification) {
    return NextResponse.json({ error: "DUPLICATE_ACTIVE_ORDER", message: "This investigation is already ordered; provide justification to add it again." }, { status: 409 });
  }
  const order = await prisma.$transaction(async (tx) => {
    const saved = await tx.investigationOrder.create({
      data: {
        visitId,
        serviceId: parsed.data.serviceId,
        eye: parsed.data.eye,
        clinicalNotes: parsed.data.clinicalNotes,
        justification: parsed.data.justification,
      },
    });
    await tx.auditLog.create({ data: { actorId: session.id, action: "INVESTIGATION_ORDERED", entityType: "InvestigationOrder", entityId: saved.id, after: parsed.data } });
    return saved;
  });
  return NextResponse.json({ order }, { status: 201 });
}
