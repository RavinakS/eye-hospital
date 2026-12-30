import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { followUpSchema } from "@/server/validators/doctor";
import { ensureDoctorVisitEditable } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const parsed = followUpSchema.safeParse(body);
  if (!visitId || !parsed.success) return NextResponse.json({ error: "Invalid review date", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try { await ensureDoctorVisitEditable(visitId, session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: 409 }); }

  const date = new Date(`${parsed.data.reviewDate}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date < new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z")) {
    return NextResponse.json({ error: "Review date cannot be before today" }, { status: 400 });
  }
  const visit = await prisma.$transaction(async (tx) => {
    const saved = await tx.visit.update({ where: { id: visitId }, data: { reviewDate: date } });
    await tx.auditLog.create({ data: { actorId: session.id, action: "FOLLOW_UP_UPDATED", entityType: "Visit", entityId: visitId, after: { reviewDate: parsed.data.reviewDate } } });
    return saved;
  });
  return NextResponse.json({ visit });
}
