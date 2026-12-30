import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import {
  allergySchema,
  complaintsSchema,
  glassRxSchema,
  historySchema,
  iopSchema,
  visionSchema,
} from "@/server/validators/optometry";
import {
  calculateCorrectedIop,
  calculateNearSph,
  ensureEditableExamination,
  mapEyeSite,
} from "@/server/services/optometryService";

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession(["OPTOMETRIST", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }

  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const section = typeof body.section === "string" ? body.section : "";
  if (!visitId) return NextResponse.json({ error: "visitId is required" }, { status: 400 });

  try {
    const visit = await prisma.visit.findFirst({
      where: { id: visitId, deletedAt: null },
      select: { id: true, patientId: true, stage: true },
    });
    if (!visit) return NextResponse.json({ error: "Visit not found" }, { status: 404 });
    if (visit.stage !== "OPTOM") return NextResponse.json({ error: "EXAMINATION_LOCKED" }, { status: 409 });
    const examination = await ensureEditableExamination(visitId);
    if (typeof body.revision === "number" && body.revision !== examination.revision) {
      return NextResponse.json(
        { error: "STALE_REVISION", currentRevision: examination.revision },
        { status: 409 },
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      let saved: unknown = null;
      if (section === "complaints") {
        const parsed = complaintsSchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        await tx.visitComplaint.deleteMany({ where: { visitId } });
        await tx.visitComplaint.createMany({
          data: parsed.data.complaints.map((item) => ({
            visitId,
            complaintId: item.complaintId,
            durationValue: item.durationValue,
            durationUnit: item.durationUnit,
            eye: mapEyeSite(item.eye),
          })),
          skipDuplicates: true,
        });
        saved = parsed.data.complaints;
      } else if (section === "history") {
        const parsed = historySchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        await tx.optometryExamination.upsert({
          where: { visitId },
          update: parsed.data,
          create: { visitId, ...parsed.data },
        });
        saved = parsed.data;
      } else if (section === "allergies") {
        const parsed = allergySchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        const uniqueAllergies = new Map<string, (typeof parsed.data.allergies)[number]>();
        for (const allergy of parsed.data.allergies) {
          const key = allergy.medicineName.trim().replace(/\s+/g, " ").toLowerCase();
          if (!uniqueAllergies.has(key)) uniqueAllergies.set(key, allergy);
        }
        const normalizedAllergies = [...uniqueAllergies.values()];
        await tx.optometryDrugAllergy.deleteMany({ where: { examinationId: examination.id } });
        if (!parsed.data.nkda) {
          await tx.optometryDrugAllergy.createMany({
            data: normalizedAllergies.map((item) => ({
              examinationId: examination.id,
              medicineId: item.medicineId,
              medicineName: item.medicineName,
              medicineSalt: item.medicineSalt,
              severity: item.severity,
            })),
          });
        }
        await tx.optometryExamination.update({
          where: { id: examination.id },
          data: { nkda: parsed.data.nkda },
        });
        saved = parsed.data;
      } else if (section === "vision") {
        const parsed = visionSchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        for (const eye of ["RE", "LE"] as const) {
          const data = parsed.data[eye];
          if (!data) continue;
          await tx.optometryReading.upsert({
            where: { visitId_eye: { visitId, eye } },
            update: data,
            create: { visitId, eye, ...data },
          });
        }
        saved = parsed.data;
      } else if (section === "glassRx") {
        const parsed = glassRxSchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        const calculated: Record<string, unknown> = {};
        for (const eye of ["RE", "LE"] as const) {
          const data = parsed.data[eye];
          if (!data) continue;
          const nearSph = data.nearSph?.trim() ? data.nearSph : calculateNearSph(data.sph, data.add);
          const reading = await tx.optometryReading.upsert({
            where: { visitId_eye: { visitId, eye } },
            update: {
              sph: data.sph,
              cyl: data.cyl,
              axis: data.axis,
              add: data.add,
              nearSph,
              nearCyl: data.cyl,
              nearAxis: data.axis,
              nearAdd: data.add,
              nearSphCalculated: !data.nearSph?.trim(),
            },
            create: {
              visitId,
              eye,
              sph: data.sph,
              cyl: data.cyl,
              axis: data.axis,
              add: data.add,
              nearSph,
              nearCyl: data.cyl,
              nearAxis: data.axis,
              nearAdd: data.add,
              nearSphCalculated: !data.nearSph?.trim(),
            },
          });
          calculated[eye] = reading;
        }
        saved = calculated;
      } else if (section === "iop") {
        const parsed = iopSchema.safeParse(body.payload);
        if (!parsed.success) return { validationError: parsed.error.flatten() };
        const reCorrectedIop = calculateCorrectedIop(parsed.data.reIop, parsed.data.reCct);
        const leCorrectedIop = calculateCorrectedIop(parsed.data.leIop, parsed.data.leCct);
        await tx.optometryExamination.update({
          where: { id: examination.id },
          data: {
            iopMethod: parsed.data.iopMethod,
            reIop: parsed.data.reIop,
            leIop: parsed.data.leIop,
            reCct: parsed.data.reCct,
            leCct: parsed.data.leCct,
            reCorrectedIop,
            leCorrectedIop,
          },
        });
        saved = { ...parsed.data, reCorrectedIop, leCorrectedIop };
      } else {
        return { validationError: { formErrors: ["Unknown section"], fieldErrors: {} } };
      }
      const revision = await tx.optometryExamination.update({
        where: { id: examination.id },
        data: { revision: { increment: 1 } },
        select: { revision: true },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.id,
          action: "OPTOMETRY_AUTOSAVED",
          entityType: "Visit",
          entityId: visitId,
          after: { section, revision: revision.revision },
        },
      });
      return { saved, revision: revision.revision };
    });

    if ("validationError" in result) {
      return NextResponse.json({ error: "Invalid clinical details", issues: result.validationError }, { status: 400 });
    }
    return NextResponse.json({ ok: true, section, revision: result.revision, saved: result.saved });
  } catch (error) {
    if (error instanceof Error && error.message === "EXAMINATION_LOCKED") {
      return NextResponse.json({ error: "Examination is locked after handoff" }, { status: 409 });
    }
    throw error;
  }
}
