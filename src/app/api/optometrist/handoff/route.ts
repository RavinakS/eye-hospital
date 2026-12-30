import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession(["OPTOMETRIST", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  if (!visitId) return NextResponse.json({ error: "visitId is required" }, { status: 400 });

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: { optometryExamination: true, optometry: true },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (visit.stage !== "OPTOM") return NextResponse.json({ error: "Visit is already handed off" }, { status: 409 });

  const eyeReadings = visit.optometry.filter((reading) => reading.eye === "RE" || reading.eye === "LE");
  const hasRe = eyeReadings.some((reading) => reading.eye === "RE");
  const hasLe = eyeReadings.some((reading) => reading.eye === "LE");
  const reReading = eyeReadings.find((reading) => reading.eye === "RE");
  const leReading = eyeReadings.find((reading) => reading.eye === "LE");
  if (!hasRe || !hasLe || !reReading?.bcvaDistance || !leReading?.bcvaDistance || !reReading.nearSph || !leReading.nearSph) {
    return NextResponse.json({ error: "Save vision and near Glass Rx readings for both RE and LE" }, { status: 400 });
  }
  if (!visit.optometryExamination?.reIop || !visit.optometryExamination?.leIop || !visit.optometryExamination?.reCct || !visit.optometryExamination?.leCct) {
    return NextResponse.json({ error: "Save RE and LE IOP and CCT readings" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.visit.update({
      where: { id: visitId },
      data: { stage: "DOCTOR" },
    });
    await tx.optometryExamination.upsert({
      where: { visitId },
      update: { lockedAt: new Date() },
      create: { visitId, lockedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: "OPTOMETRY_COMPLETED_HANDOFF",
        entityType: "Visit",
        entityId: visitId,
        after: { stage: "DOCTOR", handoffBy: session.id },
      },
    });
    return updated;
  });

  return NextResponse.json({ visit: result, handedOff: true });
}
