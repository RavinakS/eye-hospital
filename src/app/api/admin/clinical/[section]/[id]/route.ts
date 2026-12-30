import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { complaintSchema, lookupSchema, medicineSchema, surgeryPackageSchema } from "@/server/validators/admin";
import { requireAdminWrite, normalizeMasterValue } from "@/server/services/adminService";
import { invalidateMasterCache } from "@/server/cache/masterCache";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ section: string; id: string }> },
) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const { section, id } = await context.params;
  const payload = await request.json();

  const result = await prisma.$transaction(async (tx) => {
    if (section === "complaints") {
      const parsed = complaintSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid complaint", status: 400 };
      const existing = await tx.complaint.findUnique({ where: { id } });
      if (!existing || existing.deletedAt) return { error: "Complaint not found", status: 404 };
      const others = await tx.complaint.findMany({ where: { id: { not: id }, deletedAt: null }, select: { code: true, name: true } });
      if (others.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_COMPLAINT_CODE", status: 409 };
      if (others.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_COMPLAINT_NAME", status: 409 };
      const saved = await tx.complaint.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_COMPLAINT_UPDATED", entityType: "Complaint", entityId: id, before: existing, after: parsed.data } });
      return { data: saved };
    }
    if (section === "medicines") {
      const parsed = medicineSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid medicine", status: 400 };
      const existing = await tx.medicine.findUnique({ where: { id } });
      if (!existing || existing.deletedAt) return { error: "Medicine not found", status: 404 };
      const others = await tx.medicine.findMany({ where: { id: { not: id }, deletedAt: null }, select: { code: true, name: true } });
      if (others.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_MEDICINE_CODE", status: 409 };
      if (others.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_MEDICINE_NAME", status: 409 };
      const saved = await tx.medicine.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_MEDICINE_UPDATED", entityType: "Medicine", entityId: id, before: existing, after: parsed.data } });
      return { data: saved };
    }
    if (section === "packages") {
      const parsed = surgeryPackageSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid surgery package", status: 400 };
      const existing = await tx.surgeryPackage.findUnique({ where: { id } });
      if (!existing || existing.deletedAt) return { error: "Surgery package not found", status: 404 };
      const others = await tx.surgeryPackage.findMany({ where: { id: { not: id }, deletedAt: null }, select: { code: true, name: true } });
      if (others.some((item) => normalizeMasterValue(item.code) === normalizeMasterValue(parsed.data.code))) return { error: "DUPLICATE_PACKAGE_CODE", status: 409 };
      if (others.some((item) => normalizeMasterValue(item.name) === normalizeMasterValue(parsed.data.name))) return { error: "DUPLICATE_PACKAGE_NAME", status: 409 };
      const saved = await tx.surgeryPackage.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_SURGERY_PACKAGE_UPDATED", entityType: "SurgeryPackage", entityId: id, before: existing, after: parsed.data } });
      return { data: saved };
    }
    if (section === "lookups") {
      const parsed = lookupSchema.safeParse(payload);
      if (!parsed.success) return { error: "Invalid lookup", status: 400 };
      const existing = await tx.lookupValue.findUnique({ where: { id } });
      if (!existing || existing.deletedAt) return { error: "Lookup not found", status: 404 };
      const saved = await tx.lookupValue.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_LOOKUP_UPDATED", entityType: "LookupValue", entityId: id, before: existing, after: parsed.data } });
      return { data: saved };
    }
    return { error: "Unknown clinical master section", status: 400 };
  });
  if ("error" in result) return NextResponse.json(result, { status: result.status });
  invalidateMasterCache();
  return NextResponse.json(result);
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ section: string; id: string }> },
) {
  let session;
  try { session = await requireSession(["ADMIN"]); await requireAdminWrite(session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }
  const { section, id } = await context.params;
  const result = await prisma.$transaction(async (tx) => {
    if (section === "complaints") {
      const existing = await tx.complaint.findUnique({ where: { id } });
      if (!existing) return { error: "Complaint not found", status: 404 };
      const saved = await tx.complaint.update({ where: { id }, data: { active: false, deletedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_COMPLAINT_DEACTIVATED", entityType: "Complaint", entityId: id, before: existing, after: { active: false, deletedAt: saved.deletedAt } } });
      return { data: saved };
    }
    if (section === "medicines") {
      const existing = await tx.medicine.findUnique({ where: { id } });
      if (!existing) return { error: "Medicine not found", status: 404 };
      const saved = await tx.medicine.update({ where: { id }, data: { active: false, deletedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_MEDICINE_DEACTIVATED", entityType: "Medicine", entityId: id, before: existing, after: { active: false, deletedAt: saved.deletedAt } } });
      return { data: saved };
    }
    if (section === "packages") {
      const existing = await tx.surgeryPackage.findUnique({ where: { id } });
      if (!existing) return { error: "Surgery package not found", status: 404 };
      const saved = await tx.surgeryPackage.update({ where: { id }, data: { active: false, deletedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_SURGERY_PACKAGE_DEACTIVATED", entityType: "SurgeryPackage", entityId: id, before: existing, after: { active: false, deletedAt: saved.deletedAt } } });
      return { data: saved };
    }
    if (section === "lookups") {
      const existing = await tx.lookupValue.findUnique({ where: { id } });
      if (!existing) return { error: "Lookup not found", status: 404 };
      const saved = await tx.lookupValue.update({ where: { id }, data: { active: false, deletedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: session.id, action: "ADMIN_LOOKUP_DEACTIVATED", entityType: "LookupValue", entityId: id, before: existing, after: { active: false, deletedAt: saved.deletedAt } } });
      return { data: saved };
    }
    return { error: "Unknown clinical master section", status: 400 };
  });
  if ("error" in result) return NextResponse.json(result, { status: result.status });
  invalidateMasterCache();
  return NextResponse.json(result);
}
