import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/server/auth/authorize";
import { estimateSchema } from "@/server/validators/counselor";
import { calculateEstimate } from "@/server/services/counselorService";

export async function POST(request: NextRequest) {
  try { await requireSession(["COUNSELOR", "ADMIN"]); }
  catch (error) { const forbidden = error instanceof Error && error.message === "FORBIDDEN"; return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 }); }
  const parsed = estimateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid estimate", issues: parsed.error.flatten() }, { status: 400 });
  try {
    const estimate = await calculateEstimate(
      parsed.data.surgeryPackageId,
      parsed.data.bedCategory,
      parsed.data.serviceIds || [],
      parsed.data.discountPct || 0,
    );
    return NextResponse.json({ estimate });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Estimate failed" }, { status: 400 });
  }
}
