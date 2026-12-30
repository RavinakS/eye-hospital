import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { serviceSchema } from "@/server/validators/admin";
import { normalizeMasterValue, requireAdminWrite } from "@/server/services/adminService";
import { getCachedMaster, invalidateMasterCache, setCachedMaster } from "@/server/cache/masterCache";

export async function GET(request: NextRequest) {
  let session;
  try { session = await requireSession(["ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  void session;

  const query = request.nextUrl.searchParams.get("q")?.trim() || "";
  const cacheKey = `admin:services:${normalizeMasterValue(query)}`;
  let services = getCachedMaster<any[]>(cacheKey);
  let cacheStatus = "HIT";
  if (!services) {
    cacheStatus = "MISS";
    services = await prisma.service.findMany({
      where: {
        deletedAt: null,
        ...(query ? {
          OR: [
            { code: { contains: query, mode: "insensitive" } },
            { name: { contains: query, mode: "insensitive" } },
            { department: { contains: query, mode: "insensitive" } },
          ],
        } : {}),
      },
      include: { rates: true },
      orderBy: { name: "asc" },
    });
    setCachedMaster(cacheKey, services);
  }
  const response = NextResponse.json({ services });
  response.headers.set("X-Cache", cacheStatus);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const parsed = serviceSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid service", issues: parsed.error.flatten() }, { status: 400 });

  const codeNormalized = normalizeMasterValue(parsed.data.code);
  const nameNormalized = normalizeMasterValue(parsed.data.name);
  const existing = await prisma.service.findMany({ where: { deletedAt: null }, select: { id: true, code: true, name: true } });
  if (existing.some((item) => normalizeMasterValue(item.code) === codeNormalized)) {
    return NextResponse.json({ error: "DUPLICATE_SERVICE_CODE" }, { status: 409 });
  }
  if (existing.some((item) => normalizeMasterValue(item.name) === nameNormalized)) {
    return NextResponse.json({ error: "DUPLICATE_SERVICE_NAME" }, { status: 409 });
  }

  const service = await prisma.$transaction(async (tx) => {
    const saved = await tx.service.create({ data: parsed.data });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "ADMIN_SERVICE_CREATED", entityType: "Service", entityId: saved.id, after: parsed.data },
    });
    return saved;
  });
  invalidateMasterCache("admin:");
  invalidateMasterCache("public:");
  return NextResponse.json({ service }, { status: 201 });
}
