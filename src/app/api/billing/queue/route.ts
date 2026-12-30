import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function GET() {
  try { await requireSession(["BILLING", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }

  const visits = await prisma.visit.findMany({
    where: { stage: "BILLING", deletedAt: null, consultationStatus: "SIGNED" },
    include: {
      patient: true,
      doctor: { select: { id: true, name: true } },
      diagnoses: { where: { deletedAt: null } },
      investigations: { include: { service: true }, where: { deletedAt: null } },
      surgeryBookings: { where: { deletedAt: null, status: "CONFIRMED" }, include: { surgeryPackage: true, theatre: true } },
      bills: { include: { lines: true, payments: true }, orderBy: { createdAt: "desc" } },
    },
    orderBy: { visitDate: "desc" },
  });
  return NextResponse.json({ visits });
}
