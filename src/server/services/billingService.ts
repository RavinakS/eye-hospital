import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export const BILL_SERIES = "OP/26-27";
export const ADVANCE_SERIES = "AR/26-27";

export function rupeesToPaise(value: number) {
  return Math.round(value * 100);
}

export async function nextGaplessNumber(type: "BILL" | "ADVANCE", tx: Prisma.TransactionClient) {
  const id = type === "BILL" ? BILL_SERIES : ADVANCE_SERIES;
  if (type === "BILL") {
    const counter = await tx.billingSequence.upsert({
      where: { id },
      update: { lastNumber: { increment: 1 } },
      create: { id, lastNumber: 1, updatedAt: new Date() },
    });
    return `${id}/${String(counter.lastNumber).padStart(4, "0")}`;
  }
  const counter = await tx.advanceSequence.upsert({
    where: { id },
    update: { lastNumber: { increment: 1 } },
    create: { id, lastNumber: 1, updatedAt: new Date() },
  });
  return `${id}/${String(counter.lastNumber).padStart(4, "0")}`;
}
