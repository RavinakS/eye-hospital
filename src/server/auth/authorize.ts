import "server-only";

import type { Role } from "@prisma/client";
import { getSession, type SessionUser } from "./session";

export async function requireSession(allowedRoles?: Role[]): Promise<SessionUser> {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}
