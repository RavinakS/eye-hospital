import { NextResponse } from "next/server";
import { getSession } from "@/server/auth/session";

export async function GET() {
  const session = await getSession();
  if (!session) {
    const response = NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  const response = NextResponse.json({ user: session });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
