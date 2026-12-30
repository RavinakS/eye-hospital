import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { bookingSchema } from "@/server/validators/counselor";
import { calculateEstimate, validateSurgeryDate } from "@/server/services/counselorService";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  try { await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { visitId } = await context.params;
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      surgeryAdvice: { include: { surgeryPackage: true }, where: { deletedAt: null } },
      surgeryBookings: { include: { theatre: true, surgeon: { select: { id: true, name: true } }, discountApprovedBy: { select: { id: true, name: true } } } },
    },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (visit.stage !== "COUNSELOR" || visit.consultationStatus !== "SIGNED") {
    return NextResponse.json({ error: "Visit is not ready for counseling" }, { status: 409 });
  }
  return NextResponse.json({ visit });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  let session;
  try { session = await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { visitId } = await context.params;
  const parsed = bookingSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid booking details", issues: parsed.error.flatten() }, { status: 400 });

  try { await validateSurgeryDate(parsed.data.date); }
  catch (error) {
    const message = error instanceof Error ? error.message : "INVALID_DATE";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: { surgeryAdvice: { where: { deletedAt: null } } },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (visit.stage !== "COUNSELOR" || visit.consultationStatus !== "SIGNED") {
    return NextResponse.json({ error: "Visit is not ready for counseling" }, { status: 409 });
  }

  const advice = visit.surgeryAdvice[0];
  if (!advice) return NextResponse.json({ error: "Signed doctor surgery advice is required" }, { status: 400 });
  if (advice.surgeryPackageId !== parsed.data.surgeryPackageId) {
    return NextResponse.json({ error: "Booking package must match signed doctor surgery advice" }, { status: 400 });
  }
  const existingBooking = await prisma.surgeryBooking.findFirst({
    where: { visitId, deletedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (existingBooking?.status === "CONFIRMED") {
    return NextResponse.json({ error: "Confirmed surgery bookings cannot be edited" }, { status: 409 });
  }

  const surgeon = await prisma.user.findFirst({
    where: { id: parsed.data.surgeonId, role: "DOCTOR", active: true, deletedAt: null },
  });
  if (!surgeon) return NextResponse.json({ error: "Valid surgeon is required" }, { status: 400 });
  const theatre = await prisma.theatre.findFirst({
    where: { id: parsed.data.theatreId, active: true, deletedAt: null },
  });
  if (!theatre) return NextResponse.json({ error: "Valid theatre is required" }, { status: 400 });

  const estimate = await calculateEstimate(
    parsed.data.surgeryPackageId,
    parsed.data.bedCategory,
    parsed.data.serviceIds || [],
    parsed.data.discountPct || 0,
  );
  const discountRequiresApproval = (parsed.data.discountPct || 0) > estimate.maxDiscountPct;

  let followUpDate: Date | null = null;
  if (parsed.data.followUpDate) {
    const date = new Date(`${parsed.data.followUpDate}T00:00:00.000Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (Number.isNaN(date.getTime()) || date < today) {
      return NextResponse.json({ error: "INVALID_FOLLOW_UP_DATE" }, { status: 400 });
    }
    followUpDate = date;
  }

  const surgeryDate = new Date(`${parsed.data.date}T00:00:00.000Z`);
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.surgeryBooking.findFirst({
      where: { visitId, deletedAt: null },
      orderBy: { createdAt: "desc" },
    });
    const before = existing
      ? { status: existing.status, theatreId: existing.theatreId, date: existing.date, slot: existing.slot }
      : {};

    const data = {
      surgeryPackageId: parsed.data.surgeryPackageId,
      theatreId: parsed.data.theatreId,
      date: surgeryDate,
      slot: parsed.data.slot,
      status: existing?.status || "PENDING",
      surgeonId: parsed.data.surgeonId,
      operationType: parsed.data.operationType,
      anaesthesiaType: parsed.data.anaesthesiaType,
      eye: parsed.data.eye,
      bedCategory: parsed.data.bedCategory,
      payor: parsed.data.payor,
      clinicalNotes: parsed.data.clinicalNotes,
      followUpDate,
      discountPct: parsed.data.discountPct || 0,
      discountApproved: existing
        ? existing.discountPct === (parsed.data.discountPct || 0)
          ? existing.discountApproved
          : !discountRequiresApproval
        : !discountRequiresApproval,
      packageSnapshotPaise: estimate.packagePaise,
      serviceSnapshotPaise: estimate.servicePaise,
      subtotalSnapshotPaise: estimate.subtotalPaise,
      discountSnapshotPaise: estimate.discountPaise,
      estimateSnapshotPaise: estimate.estimatePaise,
    };
    const saved = existing
      ? await tx.surgeryBooking.update({ where: { id: existing.id }, data })
      : await tx.surgeryBooking.create({
          data: { adviceId: advice.id, visitId, ...data },
        });
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: existing ? "SURGERY_BOOKING_UPDATED" : "SURGERY_BOOKING_CREATED",
        entityType: "SurgeryBooking",
        entityId: saved.id,
        before,
        after: data,
      },
    });
    return saved;
  });
  return NextResponse.json({ booking: result, estimate });
}
