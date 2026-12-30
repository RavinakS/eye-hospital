import { NextRequest } from "next/server";
import { POST as autosave } from "../autosave/route";

export async function POST(request: NextRequest) {
  const body = await request.json();
  return autosave(new NextRequest(request.url, {
    method: "POST",
    headers: request.headers,
    body: JSON.stringify({ visitId: body.visitId, section: "glassRx", payload: { RE: body.RE, LE: body.LE } }),
  }));
}
