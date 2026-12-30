import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { prescriptionsSchema } from "@/server/validators/doctor";
import { ensureDoctorVisitEditable, findAllergyConflicts } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  let session;
  try { session = await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 }); }

  const body = await request.json();
  const visitId = typeof body.visitId === "string" ? body.visitId : "";
  const parsed = prescriptionsSchema.safeParse(body);
  if (!visitId || !parsed.success) return NextResponse.json({ error: "Invalid prescription", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  try { await ensureDoctorVisitEditable(visitId, session); }
  catch (error) { return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "CONSULTATION_LOCKED" ? 409 : 403 }); }

  const conflicts = await findAllergyConflicts(visitId, parsed.data.medicines.map((item) => item.medicineId));
  const conflictIds = new Set(conflicts.map((item) => item.medicineId));
  const unresolved = parsed.data.medicines.filter((item) => conflictIds.has(item.medicineId) && !item.allergyOverrideReason);
  if (unresolved.length) {
    return NextResponse.json({ error: "ALLERGY_CONFLICT", conflicts, unresolvedMedicineIds: unresolved.map((item) => item.medicineId) }, { status: 409 });
  }

  const prescription = await prisma.$transaction(async (tx) => {
    const existing = await tx.prescription.findFirst({ where: { visitId, deletedAt: null } });
    const saved = existing
      ? await tx.prescription.update({
          where: { id: existing.id },
          data: { eye: "BE", notes: body.notes || null, signedAt: null },
        })
      : await tx.prescription.create({
          data: { visitId, eye: "BE", notes: body.notes || null },
        });
    await tx.prescriptionLine.deleteMany({ where: { prescriptionId: saved.id } });
    await tx.prescriptionLine.createMany({
      data: await Promise.all(parsed.data.medicines.map(async (item) => {
        const medicine = await tx.medicine.findUnique({ where: { id: item.medicineId } });
        return {
          prescriptionId: saved.id,
          medicineId: item.medicineId,
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          instructions: item.instructions,
          allergyOverrideReason: conflictIds.has(item.medicineId) ? item.allergyOverrideReason : null,
          allergySaltSnapshot: medicine?.salt,
        };
      })),
    });

    for (const item of parsed.data.medicines.filter((line) => conflictIds.has(line.medicineId))) {
      await tx.auditLog.create({
        data: {
          actorId: session.id,
          action: "ALLERGY_OVERRIDE_RECORDED",
          entityType: "Prescription",
          entityId: saved.id,
          after: { medicineId: item.medicineId, reason: item.allergyOverrideReason, timestamp: new Date().toISOString() },
        },
      });
    }
    await tx.auditLog.create({
      data: { actorId: session.id, action: "DOCTOR_PRESCRIPTION_SAVED", entityType: "Prescription", entityId: saved.id, after: { visitId, medicineCount: parsed.data.medicines.length } },
    });
    return tx.prescription.findUnique({ where: { id: saved.id }, include: { lines: { include: { medicine: true } } } });
  });
  return NextResponse.json({ prescription, conflicts: [] });
}
