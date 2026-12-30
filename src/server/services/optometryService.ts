import { prisma } from "@/lib/prisma";
import type { EyeSite, EyeValue } from "@prisma/client";

export function todayVisitDate() {
  const now = new Date();
  return new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function calculateNearSph(distanceSph?: string, add?: string) {
  if (!distanceSph || !add) return null;
  const distance = Number(distanceSph.replace("+", ""));
  const addition = Number(add.replace("+", ""));
  if (!Number.isFinite(distance) || !Number.isFinite(addition)) return null;
  const value = Math.round((distance + addition) * 100) / 100;
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;
}

export function calculateCorrectedIop(iop: number, cct: number) {
  const value = iop + (545 - cct) * 0.05;
  return Math.round(value * 10) / 10;
}

export async function ensureVisitForExamination(visitId: string, patientId?: string) {
  const visit = await prisma.visit.findFirst({
    where: {
      id: visitId,
      deletedAt: null,
      ...(patientId ? { patientId } : {}),
    },
  });
  if (!visit) throw new Error("VISIT_NOT_FOUND");
  return visit;
}

export async function ensureEditableExamination(visitId: string) {
  const visit = await ensureVisitForExamination(visitId);
  if (visit.stage !== "OPTOM") throw new Error("EXAMINATION_LOCKED");
  const examination = await prisma.optometryExamination.upsert({
    where: { visitId },
    update: {},
    create: { visitId },
  });
  if (examination.lockedAt) throw new Error("EXAMINATION_LOCKED");
  return examination;
}

export async function incrementRevision(visitId: string) {
  return prisma.optometryExamination.update({
    where: { visitId },
    data: { revision: { increment: 1 } },
  });
}

export function mapEyeSite(value: "RE" | "LE" | "BE" | "RE>LE" | "LE>RE" | "NA"): EyeSite {
  if (value === "RE>LE") return "RE_GT_LE";
  if (value === "LE>RE") return "LE_GT_RE";
  return value as EyeSite;
}
