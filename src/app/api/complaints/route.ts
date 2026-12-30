import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function GET() {
  try {
    await requireSession(["OPTOMETRIST", "ADMIN", "DOCTOR"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }
  return NextResponse.json({
    complaints: await prisma.complaint.findMany({
      where: { active: true, deletedAt: null },
      orderBy: { name: "asc" },
    }),
  });
}
