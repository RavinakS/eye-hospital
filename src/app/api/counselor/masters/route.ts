import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { nextWorkingDate } from "@/server/services/counselorService";

export async function GET() {
  try { await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }

  const [theatres, surgeons, packages, services, holidays] = await Promise.all([
    prisma.theatre.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { role: "DOCTOR", active: true, deletedAt: null }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.surgeryPackage.findMany({ where: { active: true, deletedAt: null }, include: { rates: true }, orderBy: { name: "asc" } }),
    prisma.service.findMany({ where: { active: true, deletedAt: null }, include: { rates: { where: { branch: "MAIN" } } }, orderBy: { name: "asc" } }),
    prisma.lookupValue.findMany({ where: { type: "HOLIDAY", active: true, deletedAt: null }, select: { code: true, name: true }, orderBy: { code: "asc" } }),
  ]);
  return NextResponse.json({
    theatres,
    surgeons,
    packages,
    services,
    holidays,
    otSlots: ["08:00-10:00", "10:00-12:00", "12:00-14:00", "14:00-16:00", "16:00-18:00"],
    defaultDate: await nextWorkingDate(),
  });
}
