import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { statusSchema } from "@/server/validators/counselor";
import { calculateEstimate, validateSurgeryDate } from "@/server/services/counselorService";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  let session;
  try { session = await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { visitId } = await context.params;
  const parsed = statusSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid surgery status", issues: parsed.error.flatten() }, { status: 400 });

  if ((parsed.data.status === "POSTPONED" || parsed.data.status === "CANCELLED") && !parsed.data.reason) {
    return NextResponse.json({ error: "A reason is required for this status" }, { status: 400 });
  }
  if (parsed.data.status === "PENDING" && !parsed.data.followUpDate) {
    return NextResponse.json({ error: "A follow-up date is required when status is PENDING" }, { status: 400 });
  }

  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      surgeryAdvice: { where: { deletedAt: null }, include: { surgeryPackage: true } },
      surgeryBookings: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (visit.stage !== "COUNSELOR" || visit.consultationStatus !== "SIGNED") {
    return NextResponse.json({ error: "Visit is not ready for counseling" }, { status: 409 });
  }
  const booking = visit.surgeryBookings[0];
  if (!booking) return NextResponse.json({ error: "Create surgery booking details before changing status" }, { status: 400 });

  const validTransitions: Record<string, string[]> = {
    PENDING: ["CONFIRMED", "POSTPONED", "CANCELLED"],
    CONFIRMED: ["POSTPONED", "CANCELLED"],
    POSTPONED: ["PENDING", "CONFIRMED", "CANCELLED"],
    CANCELLED: [],
  };
  if (booking.status !== parsed.data.status && !validTransitions[booking.status]?.includes(parsed.data.status)) {
    return NextResponse.json({ error: "Invalid surgery status transition" }, { status: 409 });
  }

  if (parsed.data.status === "CONFIRMED") {
    const required = [
      booking.surgeonId,
      booking.date,
      booking.theatreId,
      booking.slot,
      booking.operationType,
      booking.anaesthesiaType,
      booking.eye,
      booking.bedCategory,
      booking.payor,
    ];
    if (required.some((value) => value === null || value === undefined || value === "")) {
      return NextResponse.json({ error: "All mandatory booking details are required for confirmation" }, { status: 400 });
    }
    const maxDiscountPct = visit.surgeryAdvice[0]?.surgeryPackage.maxDiscountPct ?? 10;
    if (booking.discountPct > maxDiscountPct && !booking.discountApproved) {
      return NextResponse.json({
        error: "DISCOUNT_APPROVAL_PENDING",
        maxDiscountPct,
      }, { status: 409 });
    }
  }

  try {
    if (parsed.data.status === "CONFIRMED") await validateSurgeryDate(booking.date.toISOString().slice(0, 10));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "INVALID_SURGERY_DATE" }, { status: 400 });
  }

  const followUpDate = parsed.data.followUpDate
    ? new Date(`${parsed.data.followUpDate}T00:00:00.000Z`)
    : booking.followUpDate;
  if (parsed.data.followUpDate) {
    if (Number.isNaN(followUpDate?.getTime()) || followUpDate!.toISOString().slice(0, 10) !== parsed.data.followUpDate) {
      return NextResponse.json({ error: "INVALID_FOLLOW_UP_DATE" }, { status: 400 });
    }
  }
  if ((parsed.data.status === "PENDING" || parsed.data.status === "POSTPONED") && !followUpDate) {
    return NextResponse.json({ error: "A follow-up date is required" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    if (parsed.data.status === "CONFIRMED") {
      const occupied = await tx.surgeryBooking.findFirst({
        where: {
          theatreId: booking.theatreId!,
          date: booking.date,
          slot: booking.slot,
          status: "CONFIRMED",
          deletedAt: null,
          id: { not: booking.id },
        },
      });
      if (occupied) throw new Error("OT_SLOT_CONFLICT");
    }

    const before = { status: booking.status, reason: booking.reason, followUpDate: booking.followUpDate };
    const updated = await tx.surgeryBooking.update({
      where: { id: booking.id },
      data: {
        status: parsed.data.status,
        reason: parsed.data.status === "POSTPONED" || parsed.data.status === "CANCELLED" ? parsed.data.reason : null,
        followUpDate,
      },
    });
    if (parsed.data.status === "CONFIRMED") {
      await tx.visit.update({
        where: { id: visitId },
        data: { stage: "BILLING" },
      });
    } else {
      await tx.visit.update({
        where: { id: visitId },
        data: { stage: "COUNSELOR" },
      });
    }
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: "SURGERY_STATUS_CHANGED",
        entityType: "SurgeryBooking",
        entityId: booking.id,
        before,
        after: { status: parsed.data.status, reason: updated.reason, followUpDate: updated.followUpDate },
      },
    });
    return updated;
  }, { maxWait: 10000, timeout: 15000 }).catch((error) => {
    if (error instanceof Error && error.message === "OT_SLOT_CONFLICT") return null;
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return null;
    throw error;
  });

  if (!result) return NextResponse.json({ error: "OT_SLOT_CONFLICT", message: "This theatre, date and slot is already confirmed" }, { status: 409 });
  return NextResponse.json({ booking: result, nextStage: parsed.data.status === "CONFIRMED" ? "BILLING" : null });
}
