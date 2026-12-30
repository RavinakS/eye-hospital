import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { serviceSchema } from "@/server/validators/admin";
import { normalizeMasterValue, requireAdminWrite } from "@/server/services/adminService";
import { invalidateMasterCache } from "@/server/cache/masterCache";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const { id } = await context.params;
  const parsed = serviceSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid service", issues: parsed.error.flatten() }, { status: 400 });

  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) return NextResponse.json({ error: "Service not found" }, { status: 404 });
  const others = await prisma.service.findMany({ where: { id: { not: id }, deletedAt: null }, select: { code: true, name: true } });
  if (others.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) {
    return NextResponse.json({ error: "DUPLICATE_SERVICE_CODE" }, { status: 409 });
  }
  if (others.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) {
    return NextResponse.json({ error: "DUPLICATE_SERVICE_NAME" }, { status: 409 });
  }

  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.service.update({ where: { id }, data: parsed.data });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "ADMIN_SERVICE_UPDATED", entityType: "Service", entityId: id, before: existing, after: parsed.data },
    });
    return updated;
  });
  invalidateMasterCache();
  return NextResponse.json({ service: saved });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const { id } = await context.params;
  const existing = await prisma.service.findUnique({ where: { id } });
  if (!existing || existing.deletedAt) return NextResponse.json({ error: "Service not found" }, { status: 404 });
  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.service.update({ where: { id }, data: { active: false, deletedAt: new Date() } });
    await tx.auditLog.create({
      data: { actorId: session.id, action: "ADMIN_SERVICE_DEACTIVATED", entityType: "Service", entityId: id, before: existing, after: { active: false, deletedAt: updated.deletedAt } },
    });
    return updated;
  });
  invalidateMasterCache();
  return NextResponse.json({ service: saved });
}
