import { NextResponse } from "next/server";
import { clearSession } from "@/server/auth/session";

export async function POST() {
  await clearSession();
  const response = NextResponse.json({ ok: true });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Pragma", "no-cache");
  return response;
}
