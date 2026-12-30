import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function GET() {
  try { await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const [medicines, services, surgeryPackages] = await Promise.all([
    prisma.medicine.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.service.findMany({ where: { active: true, deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.surgeryPackage.findMany({ where: { active: true, deletedAt: null }, include: { rates: true }, orderBy: { name: "asc" } }),
  ]);
  return NextResponse.json({ medicines, services, surgeryPackages });
}
