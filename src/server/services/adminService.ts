import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/server/auth/session";

export function normalizeMasterValue(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function requireAdminWrite(session: SessionUser) {
  if (session.role !== "ADMIN") throw new Error("FORBIDDEN");
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  if (!user || user.role !== "ADMIN" || !user.active || user.deletedAt) throw new Error("FORBIDDEN");
}
