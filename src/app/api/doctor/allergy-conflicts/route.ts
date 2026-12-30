import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/server/auth/authorize";
import { allergyCheckSchema } from "@/server/validators/doctor";
import { findAllergyConflicts } from "@/server/services/doctorService";

export async function POST(request: NextRequest) {
  try { await requireSession(["DOCTOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const body = await request.json();
  const parsed = allergyCheckSchema.safeParse(body);
  if (!parsed.success || typeof body.visitId !== "string") return NextResponse.json({ error: "Invalid allergy check", issues: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  const conflicts = await findAllergyConflicts(body.visitId, parsed.data.medicineIds);
  return NextResponse.json({ conflicts, safe: conflicts.length === 0 });
}
