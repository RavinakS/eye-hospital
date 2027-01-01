import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { billDraftSchema, billSaveSchema } from "@/server/validators/billing";
import { nextGaplessNumber } from "@/server/services/billingService";

async function calculateVisitBill(tx: any, visitId: string, discountPct: number, includedServiceIds: string[]) {
  const visit = await tx.visit.findUnique({
    where: { id: visitId },
    include: {
      investigations: { where: { deletedAt: null }, include: { service: true } },
      surgeryBookings: { where: { deletedAt: null, status: "CONFIRMED" }, include: { surgeryPackage: true } },
    },
  });
  if (!visit) throw new Error("VISIT_NOT_FOUND");

  const bedCategory = visit.surgeryBookings[0]?.bedCategory || "GENERAL";
  const lines: Array<{
    serviceId?: string;
    surgeryPackageId?: string;
    investigationOrderId?: string;
    surgeryBookingId?: string;
    description: string;
    eye?: "RE" | "LE" | "BE";
    quantity: number;
    snapshotUnitPaise: number;
    discountPct: number;
    lineTotalPaise: number;
  }> = [];

  const billedInvestigations = await tx.billLine.findMany({
    where: {
      bill: { visitId, status: "SAVED", deletedAt: null },
      investigationOrderId: { not: null },
    },
    select: { investigationOrderId: true },
  });
  const billedIds = new Set(billedInvestigations.map((line: any) => line.investigationOrderId));

  for (const order of visit.investigations) {
    if (billedIds.has(order.id)) continue;
    const rate = await tx.serviceRate.findFirst({
      where: { serviceId: order.serviceId, bedCategory, branch: "MAIN" },
      select: { amountPaise: true },
    });
    const unit = rate?.amountPaise ?? 0;
    const lineDiscount = Math.round((unit * discountPct) / 100);
    lines.push({
      serviceId: order.serviceId,
      investigationOrderId: order.id,
      description: order.service.name,
      eye: order.eye,
      quantity: 1,
      snapshotUnitPaise: unit,
      discountPct,
      lineTotalPaise: unit - lineDiscount,
    });
  }

  for (const booking of visit.surgeryBookings) {
    const billed = await tx.billLine.findFirst({
      where: { bill: { visitId, status: "SAVED", deletedAt: null }, surgeryBookingId: booking.id },
    });
    if (billed) continue;
    const packageRate = await tx.surgeryPackageRate.findFirst({
      where: { surgeryPackageId: booking.surgeryPackageId, bedCategory: booking.bedCategory || bedCategory },
      select: { amountPaise: true },
    });
    const unit = packageRate?.amountPaise ?? 0;
    const lineDiscount = Math.round((unit * discountPct) / 100);
    lines.push({
      surgeryPackageId: booking.surgeryPackageId,
      surgeryBookingId: booking.id,
      description: booking.surgeryPackage.name,
      eye: booking.eye || undefined,
      quantity: 1,
      snapshotUnitPaise: unit,
      discountPct,
      lineTotalPaise: unit - lineDiscount,
    });
  }

  if (includedServiceIds.length) {
    const existingInvestigationIds = new Set(lines.map((line) => line.investigationOrderId).filter(Boolean));
    const services = await tx.service.findMany({
      where: { id: { in: includedServiceIds }, active: true, deletedAt: null },
      include: { rates: { where: { bedCategory, branch: "MAIN" } } },
    });
    for (const service of services) {
      if (existingInvestigationIds.size && lines.some((line) => line.serviceId === service.id)) continue;
      const unit = service.rates[0]?.amountPaise ?? 0;
      const lineDiscount = Math.round((unit * discountPct) / 100);
      lines.push({
        serviceId: service.id,
        description: service.name,
        eye: undefined,
        quantity: 1,
        snapshotUnitPaise: unit,
        discountPct,
        lineTotalPaise: unit - lineDiscount,
      });
    }
  }

  const subtotal = lines.reduce((sum, line) => sum + line.snapshotUnitPaise * line.quantity, 0);
  const discount = lines.reduce((sum, line) => sum + (line.snapshotUnitPaise * line.quantity - line.lineTotalPaise), 0);
  return { visit, bedCategory, lines, subtotal, discount, total: subtotal - discount };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  try { await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { visitId } = await context.params;
  const visit = await prisma.visit.findUnique({
    where: { id: visitId },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      diagnoses: { where: { deletedAt: null } },
      investigations: { include: { service: true }, where: { deletedAt: null } },
      surgeryBookings: { include: { surgeryPackage: true, theatre: true }, where: { deletedAt: null, status: "CONFIRMED" } },
      bills: { include: { lines: true, payments: true, advanceAdjustments: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!visit || visit.deletedAt) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
  if (visit.stage !== "BILLING" && visit.stage !== "DONE") {
    return NextResponse.json({ error: "Visit is not ready for billing" }, { status: 409 });
  }
  return NextResponse.json({ visit });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ visitId: string }> },
) {
  let session;
  try { session = await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const { visitId } = await context.params;
  const parsed = billDraftSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid bill", issues: parsed.error.flatten() }, { status: 400 });

  let bill;
  try {
  if (parsed.data.idempotencyKey) {
    const repeated = await prisma.bill.findUnique({
      where: { idempotencyKey: parsed.data.idempotencyKey },
      include: { lines: true, payments: true },
    });
    if (repeated) return NextResponse.json({ bill: repeated, reused: true }, { status: 200 });
  }
  bill = await prisma.$transaction(async (tx) => {
    if (parsed.data.idempotencyKey) {
      const repeatedInside = await tx.bill.findUnique({
        where: { idempotencyKey: parsed.data.idempotencyKey },
        include: { lines: true, payments: true },
      });
      if (repeatedInside) return repeatedInside;
    }
    const visit = await tx.visit.findUnique({ where: { id: visitId } });
    if (!visit || visit.deletedAt) throw new Error("VISIT_NOT_FOUND");
    if (visit.stage !== "BILLING" && visit.stage !== "DONE") throw new Error("VISIT_NOT_READY");

    let existing = parsed.data.billId
      ? await tx.bill.findUnique({ where: { id: parsed.data.billId } })
      : await tx.bill.findFirst({ where: { visitId, status: "DRAFT", deletedAt: null }, orderBy: { createdAt: "desc" } });
    if (existing && existing.status === "SAVED") throw new Error("SAVED_BILL_IMMUTABLE");
    if (existing && existing.status === "CANCELLED") throw new Error("CANCELLED_BILL_IMMUTABLE");

    const discountPct = parsed.data.discountPct || 0;
    const includedServiceIds = parsed.data.includedServiceIds || [];
    const calculation = await calculateVisitBill(tx, visitId, discountPct, includedServiceIds);
    if (calculation.lines.length === 0) {
      throw new Error("NO_UNBilled_ORDERS");
    }

    if (existing) {
      await tx.billLine.deleteMany({ where: { billId: existing.id } });
      await tx.bill.update({
        where: { id: existing.id },
        data: { subtotalPaise: calculation.subtotal, discountPaise: calculation.discount, totalPaise: calculation.total, taxPaise: 0, idempotencyKey: parsed.data.idempotencyKey },
      });
      await tx.billLine.createMany({ data: calculation.lines.map((line) => ({ billId: existing!.id, billedAt: new Date(), ...line })) });
      await tx.auditLog.create({
        data: { actorId: session.id, action: "BILL_DRAFT_UPDATED", entityType: "Bill", entityId: existing.id, after: { subtotalPaise: calculation.subtotal, discountPaise: calculation.discount, totalPaise: calculation.total } },
      });
      return tx.bill.findUnique({ where: { id: existing.id }, include: { lines: true, payments: true } });
    }

    const created = await tx.bill.create({
      data: {
        visitId,
        status: "DRAFT",
        subtotalPaise: calculation.subtotal,
        discountPaise: calculation.discount,
        taxPaise: 0,
        totalPaise: calculation.total,
        idempotencyKey: parsed.data.idempotencyKey,
      },
    });
    await tx.billLine.createMany({ data: calculation.lines.map((line) => ({ billId: created.id, billedAt: new Date(), ...line })) });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "BILL_DRAFT_CREATED", entityType: "Bill", entityId: created.id, after: { subtotalPaise: calculation.subtotal, discountPaise: calculation.discount, totalPaise: calculation.total } },
    });
    return tx.bill.findUnique({ where: { id: created.id }, include: { lines: true, payments: true } });
  }, { maxWait: 10000, timeout: 15000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create bill";
    if (message === "NO_UNBilled_ORDERS") {
      return NextResponse.json({
        error: "DUPLICATE_BILLING",
        message: "Investigation and surgery orders have already been billed",
      }, { status: 409 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ bill }, { status: 201 });
}
