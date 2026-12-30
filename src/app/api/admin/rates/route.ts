import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { serviceRateSchema } from "@/server/validators/admin";
import { requireAdminWrite } from "@/server/services/adminService";
import { invalidateMasterCache } from "@/server/cache/masterCache";
import { getCachedMaster, setCachedMaster } from "@/server/cache/masterCache";

export async function GET(request: NextRequest) {
  try { await requireSession(["ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const serviceId = request.nextUrl.searchParams.get("serviceId");
  const cacheKey = `admin:rates:${serviceId || "all"}`;
  let rates = getCachedMaster<any[]>(cacheKey);
  let cacheStatus = "HIT";
  if (!rates) {
    cacheStatus = "MISS";
    rates = await prisma.serviceRate.findMany({
      where: serviceId ? { serviceId } : undefined,
      include: { service: { select: { id: true, code: true, name: true, maxDiscountPct: true } } },
      orderBy: [{ branch: "asc" }, { bedCategory: "asc" }],
    });
    setCachedMaster(cacheKey, rates);
  }
  const response = NextResponse.json({ rates });
  response.headers.set("X-Cache", cacheStatus);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function PUT(request: NextRequest) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const parsed = serviceRateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid rate", issues: parsed.error.flatten() }, { status: 400 });
  const service = await prisma.service.findUnique({ where: { id: parsed.data.serviceId } });
  if (!service || service.deletedAt) return NextResponse.json({ error: "Service not found" }, { status: 404 });
  if (!service.rateEditable) return NextResponse.json({ error: "This service rate is not editable" }, { status: 409 });

  const existing = await prisma.serviceRate.findUnique({
    where: {
      serviceId_bedCategory_branch: {
        serviceId: parsed.data.serviceId,
        bedCategory: parsed.data.bedCategory,
        branch: parsed.data.branch,
      },
    },
  });
  const saved = await prisma.$transaction(async (tx) => {
    const rate = await tx.serviceRate.upsert({
      where: {
        serviceId_bedCategory_branch: {
          serviceId: parsed.data.serviceId,
          bedCategory: parsed.data.bedCategory,
          branch: parsed.data.branch,
        },
      },
      update: { amountPaise: parsed.data.amountPaise },
      create: parsed.data,
    });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "ADMIN_SERVICE_RATE_UPDATED", entityType: "ServiceRate", entityId: rate.id, before: existing || {}, after: parsed.data },
    });
    return rate;
  });
  invalidateMasterCache();
  const response = NextResponse.json({ rate: saved });
  response.headers.set("X-Cache", "MISS");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
