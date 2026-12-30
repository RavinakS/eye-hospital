import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { discountApprovalSchema } from "@/server/validators/counselor";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ bookingId: string }> },
) {
  let session;
  try { session = await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { bookingId } = await context.params;
  const parsed = discountApprovalSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Approval reason is required", issues: parsed.error.flatten() }, { status: 400 });

  const booking = await prisma.surgeryBooking.findUnique({ where: { id: bookingId } });
  if (!booking || booking.deletedAt) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  if (!booking.discountPct) return NextResponse.json({ error: "This booking has no discount" }, { status: 400 });

  const advice = await prisma.surgeryAdvice.findUnique({
    where: { id: booking.adviceId },
  });
  if (!advice) return NextResponse.json({ error: "Surgery advice not found" }, { status: 404 });
  const surgeryPackage = await prisma.surgeryPackage.findUnique({ where: { id: advice.surgeryPackageId } });
  if (!surgeryPackage) return NextResponse.json({ error: "Surgery package not found" }, { status: 404 });
  if (booking.discountPct <= surgeryPackage.maxDiscountPct) {
    return NextResponse.json({ error: "Approval is not required within the discount cap" }, { status: 400 });
  }

  const result = await prisma.$transaction(async (tx) => {
    const before = { discountApproved: booking.discountApproved, discountPct: booking.discountPct };
    const updated = await tx.surgeryBooking.update({
      where: { id: bookingId },
      data: {
        discountApproved: true,
        discountApprovedById: session.id,
        discountApprovedAt: new Date(),
        discountApprovalReason: parsed.data.reason,
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: "SURGERY_DISCOUNT_APPROVED",
        entityType: "SurgeryBooking",
        entityId: bookingId,
        before,
        after: { discountApproved: true, approvedBy: session.id, reason: parsed.data.reason },
      },
    });
    return updated;
  });
  return NextResponse.json({ booking: result });
}
