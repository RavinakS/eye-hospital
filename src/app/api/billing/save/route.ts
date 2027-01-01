import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { billSaveSchema } from "@/server/validators/billing";
import { nextGaplessNumber } from "@/server/services/billingService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const parsed = billSaveSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid saved bill", issues: parsed.error.flatten() }, { status: 400 });

  try {
    if (parsed.data.idempotencyKey) {
      const repeated = await prisma.bill.findUnique({
        where: { idempotencyKey: parsed.data.idempotencyKey },
        include: { lines: true, payments: true, advanceAdjustments: true },
      });
      if (repeated && repeated.status === "SAVED") {
        return NextResponse.json({ bill: repeated, reused: true }, { status: 200 });
      }
    }
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "BillingSequence" WHERE "id" = 'OP/26-27' FOR UPDATE`;
      if (parsed.data.idempotencyKey) {
        const repeatedInside = await tx.bill.findUnique({
          where: { idempotencyKey: parsed.data.idempotencyKey },
          include: { lines: true, payments: true, advanceAdjustments: true },
        });
        if (repeatedInside) return repeatedInside;
      }
      const bill = await tx.bill.findUnique({
        where: { id: parsed.data.billId },
        include: { payments: true, lines: true, advanceAdjustments: true, visit: true },
      });
      if (!bill || bill.deletedAt) throw new Error("BILL_NOT_FOUND");
      if (bill.status === "SAVED") throw new Error("SAVED_BILL_IMMUTABLE");
      if (bill.status === "CANCELLED") throw new Error("CANCELLED_BILL_IMMUTABLE");
      if (bill.visit.stage !== "BILLING") throw new Error("VISIT_NOT_READY");
      if (bill.lines.length === 0) throw new Error("EMPTY_BILL_NOT_ALLOWED");

      const linePaymentAdvance = parsed.data.advanceAmountPaise || 0;
      let advanceAdjustment = 0;
      if (parsed.data.advanceReceiptId) {
        if (!linePaymentAdvance) throw new Error("ADVANCE_AMOUNT_REQUIRED");
        const advance = await tx.advanceReceipt.findUnique({ where: { id: parsed.data.advanceReceiptId } });
        if (!advance || advance.deletedAt) throw new Error("ADVANCE_NOT_FOUND");
        if (advance.balancePaise < linePaymentAdvance) throw new Error("ADVANCE_INSUFFICIENT_BALANCE");
        if (linePaymentAdvance > bill.totalPaise) throw new Error("ADVANCE_EXCEEDS_PAYABLE");
        advanceAdjustment = linePaymentAdvance;
      } else if (linePaymentAdvance) {
        throw new Error("ADVANCE_RECEIPT_REQUIRED");
      }

      const payable = bill.totalPaise - advanceAdjustment;
      const paymentTotal = parsed.data.payments.reduce((sum, payment) => sum + payment.amountPaise, 0);
      if (paymentTotal !== payable) throw new Error("PAYMENT_TOTAL_MISMATCH");
      const cardCount = parsed.data.payments.filter((payment) => payment.mode === "CARD").length;
      if (cardCount > 1) throw new Error("ONLY_ONE_CARD_PAYMENT_ALLOWED");

      const billNumber = await nextGaplessNumber("BILL", tx);
      const before = { status: bill.status, billNumber: bill.billNumber };
      const updated = await tx.bill.update({
        where: { id: bill.id },
        data: {
          status: "SAVED",
          billNumber,
          finalizedAt: new Date(),
          idempotencyKey: parsed.data.idempotencyKey,
        },
      });

      await tx.payment.deleteMany({ where: { billId: bill.id } });
      await tx.payment.createMany({
        data: parsed.data.payments.map((payment) => ({
          billId: bill.id,
          amountPaise: payment.amountPaise,
          mode: payment.mode,
          reference: payment.reference,
          cardUsed: payment.mode === "CARD",
        })),
      });

      if (advanceAdjustment && parsed.data.advanceReceiptId) {
        const advance = await tx.advanceReceipt.findUnique({ where: { id: parsed.data.advanceReceiptId } });
        if (!advance) throw new Error("ADVANCE_NOT_FOUND");
        const updatedRows = await tx.$executeRaw`
          UPDATE "AdvanceReceipt"
          SET "balancePaise" = "balancePaise" - ${advanceAdjustment},
              "status" = CASE
                WHEN "balancePaise" - ${advanceAdjustment} = 0 THEN 'USED'
                ELSE 'PARTIALLY_USED'
              END
          WHERE "id" = ${advance.id}
            AND "balancePaise" >= ${advanceAdjustment}
        `;
        if (updatedRows !== 1) throw new Error("ADVANCE_INSUFFICIENT_BALANCE");
        await tx.advanceAdjustment.create({
          data: {
            advanceReceiptId: advance.id,
            billId: bill.id,
            amountPaise: advanceAdjustment,
          },
        });
      }

      const investigationLines = bill.lines.filter((line) => line.investigationOrderId);
      const surgeryLines = bill.lines.filter((line) => line.surgeryBookingId);
      if (investigationLines.length) {
        await tx.investigationOrder.updateMany({
          where: { id: { in: investigationLines.map((line) => line.investigationOrderId!).filter(Boolean) } },
          data: { status: "BILLED" },
        });
      }

      await tx.bill.update({
        where: { id: bill.id },
        data: { status: "SAVED" },
      });

      await tx.visit.update({
        where: { id: bill.visitId },
        data: { stage: "DONE" },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.id,
          action: "BILL_SAVED",
          entityType: "Bill",
          entityId: bill.id,
          before,
          after: {
            status: "SAVED",
            billNumber,
            totalPaise: bill.totalPaise,
            advanceAdjustmentPaise: advanceAdjustment,
            paymentTotalPaise: paymentTotal,
            billedInvestigationCount: investigationLines.length,
            billedSurgeryCount: surgeryLines.length,
          },
        },
      });
      return tx.bill.findUnique({
        where: { id: bill.id },
        include: { lines: true, payments: true, advanceAdjustments: true },
      });
    }, { maxWait: 10000, timeout: 15000 });
    return NextResponse.json({ bill: saved }, { status: 200 });
  } catch (error) {
    if (parsed.data.idempotencyKey && typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const repeated = await prisma.bill.findUnique({
        where: { idempotencyKey: parsed.data.idempotencyKey },
        include: { lines: true, payments: true, advanceAdjustments: true },
      });
      if (repeated) return NextResponse.json({ bill: repeated, reused: true }, { status: 200 });
    }
    const message = error instanceof Error ? error.message : "Could not save bill";
    const status = [
      "SAVED_BILL_IMMUTABLE",
      "CANCELLED_BILL_IMMUTABLE",
      "PAYMENT_TOTAL_MISMATCH",
      "ADVANCE_INSUFFICIENT_BALANCE",
      "ADVANCE_EXCEEDS_PAYABLE",
    ].includes(message) ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
