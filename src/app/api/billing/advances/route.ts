import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { advanceReceiptSchema } from "@/server/validators/billing";
import { ADVANCE_SERIES, nextGaplessNumber } from "@/server/services/billingService";

export async function GET(request: NextRequest) {
  try { await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const visitId = request.nextUrl.searchParams.get("visitId");
  const patientName = request.nextUrl.searchParams.get("patientName");
  const receipts = await prisma.advanceReceipt.findMany({
    where: {
      deletedAt: null,
      ...(visitId ? { visitId } : {}),
      ...(!visitId && patientName ? { patientName: { contains: patientName, mode: "insensitive" } } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ receipts });
}

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const parsed = advanceReceiptSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid advance receipt", issues: parsed.error.flatten() }, { status: 400 });

  const receipt = await prisma.$transaction(async (tx) => {
    const receiptNumber = await nextGaplessNumber("ADVANCE", tx);
    const saved = await tx.advanceReceipt.create({
      data: {
        visitId: parsed.data.visitId,
        patientName: parsed.data.patientName,
        amountPaise: parsed.data.amountPaise,
        balancePaise: parsed.data.amountPaise,
        payor: parsed.data.payor,
        mode: parsed.data.mode,
        status: "AVAILABLE",
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: session.id,
        action: "ADVANCE_RECEIPT_CREATED",
        entityType: "AdvanceReceipt",
        entityId: saved.id,
        after: { receiptNumber, amountPaise: saved.amountPaise, mode: saved.mode, status: saved.status },
      },
    });
    return tx.advanceReceipt.update({
      where: { id: saved.id },
      data: { receiptNumber },
    });
  }, { maxWait: 10000, timeout: 15000 });
  return NextResponse.json({ receipt }, { status: 201 });
}
