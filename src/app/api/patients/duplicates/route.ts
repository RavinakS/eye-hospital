import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";

export async function GET(request: NextRequest) {
  try {
    await requireSession(["FRONT_OFFICE", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const firstName = (request.nextUrl.searchParams.get("firstName") ?? "").trim();
  const mobile = (request.nextUrl.searchParams.get("mobile") ?? "").trim();
  if (!firstName || !/^[6-9]\d{9}$/.test(mobile)) {
    return NextResponse.json({ patients: [] });
  }

  const patients = await prisma.patient.findMany({
    where: {
      deletedAt: null,
      firstName: { equals: firstName, mode: "insensitive" },
      phone: mobile,
    },
    take: 10,
  });
  return NextResponse.json({ patients });
}
