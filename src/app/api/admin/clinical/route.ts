import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { complaintSchema, lookupSchema, medicineSchema, surgeryPackageSchema } from "@/server/validators/admin";
import { normalizeMasterValue, requireAdminWrite } from "@/server/services/adminService";
import { getCachedMaster, invalidateMasterCache, setCachedMaster } from "@/server/cache/masterCache";

export async function GET(request: NextRequest) {
  try { await requireSession(["ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const section = request.nextUrl.searchParams.get("section") || "complaints";
  const cacheKey = `admin:clinical:${section}`;
  let data = getCachedMaster<any>(cacheKey);
  let cacheStatus = "HIT";
  if (!data) {
    cacheStatus = "MISS";
    if (section === "complaints") data = await prisma.complaint.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });
    else if (section === "medicines") data = await prisma.medicine.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });
    else if (section === "packages") data = await prisma.surgeryPackage.findMany({ where: { deletedAt: null }, include: { rates: true }, orderBy: { name: "asc" } });
    else data = await prisma.lookupValue.findMany({ where: { deletedAt: null }, orderBy: [{ type: "asc" }, { name: "asc" }] });
    setCachedMaster(cacheKey, data);
  }
  const response = NextResponse.json({ section, data });
  response.headers.set("X-Cache", cacheStatus);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const body = await request.json();
  const section = typeof body.section === "string" ? body.section : "";
  const payload = body.data;

  const response = await prisma.$transaction(async (tx) => {
    if (section === "complaints") {
      const parsed = complaintSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid complaint", issues: parsed.error.flatten(), status: 400 };
      const all = await tx.complaint.findMany({ where: { deletedAt: null }, select: { code: true, name: true } });
      if (all.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_COMPLAINT_CODE", status: 409 };
      if (all.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_COMPLAINT_NAME", status: 409 };
      const saved = await tx.complaint.create({ data: { ...parsed.data, active: parsed.data.active ?? true } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_COMPLAINT_CREATED", entityType: "Complaint", entityId: saved.id, after: parsed.data } });
      return { data: saved };
    }
    if (section === "medicines") {
      const parsed = medicineSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid medicine", issues: parsed.error.flatten(), status: 400 };
      const all = await tx.medicine.findMany({ where: { deletedAt: null }, select: { code: true, name: true } });
      if (all.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_MEDICINE_CODE", status: 409 };
      if (all.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_MEDICINE_NAME", status: 409 };
      const saved = await tx.medicine.create({ data: { ...parsed.data, active: parsed.data.active ?? true } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_MEDICINE_CREATED", entityType: "Medicine", entityId: saved.id, after: parsed.data } });
      return { data: saved };
    }
    if (section === "packages") {
      const parsed = surgeryPackageSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid surgery package", issues: parsed.error.flatten(), status: 400 };
      const all = await tx.surgeryPackage.findMany({ where: { deletedAt: null }, select: { code: true, name: true } });
      if (all.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_PACKAGE_CODE", status: 409 };
      if (all.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_PACKAGE_NAME", status: 409 };
      const saved = await tx.surgeryPackage.create({ data: { ...parsed.data, active: parsed.data.active ?? true } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_SURGERY_PACKAGE_CREATED", entityType: "SurgeryPackage", entityId: saved.id, after: parsed.data } });
      return { data: saved };
    }
    if (section === "lookups") {
      const parsed = lookupSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid lookup", issues: parsed.error.flatten(), status: 400 };
      const existing = await tx.lookupValue.findUnique({ where: { type_code: { type: parsed.data.type, code: parsed.data.code } } });
      if (existing && !existing.deletedAt) return { error: "DUPLICATE_LOOKUP_CODE", status: 409 };
      const saved = existing
        ? await tx.lookupValue.update({ where: { id: existing.id }, data: { name: parsed.data.name, active: parsed.data.active ?? true, deletedAt: null } })
        : await tx.lookupValue.create({ data: { ...parsed.data, active: parsed.data.active ?? true } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_LOOKUP_CREATED", entityType: "LookupValue", entityId: saved.id, after: parsed.data } });
      return { data: saved };
    }
    return { error: "Unknown clinical master section", status: 400 };
  });

  if ("error" in response) return NextResponse.json(response, { status: response.status });
  invalidateMasterCache("admin:");
  invalidateMasterCache("public:");
  return NextResponse.json(response, { status: 201 });
}
