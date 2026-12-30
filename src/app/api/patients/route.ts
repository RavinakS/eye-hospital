import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/server/auth/authorize";
import { patientCreateSchema } from "@/server/validators/patient";
import { nextMrn, searchPatients } from "@/server/services/patientService";

export async function GET(request: NextRequest) {
  try {
    await requireSession(["FRONT_OFFICE", "ADMIN"]);
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "FORBIDDEN";
    return NextResponse.json({ error: String(error) }, { status: forbidden ? 403 : 401 });
  }
  const query = request.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json({ patients: await searchPatients(query) });
}

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSession(["FRONT_OFFICE", "ADMIN"]);
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401 });
  }

  const parsed = patientCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid patient details", issues: parsed.error.flatten() }, { status: 400 });
  }

  const uhid = await nextMrn();
  const firstNameMatches = await prisma.patient.findMany({
    where: {
      deletedAt: null,
      firstName: { equals: parsed.data.firstName, mode: "insensitive" },
      phone: parsed.data.mobile,
    },
    take: 10,
  });
  if (firstNameMatches.length > 0) {
    return NextResponse.json(
      {
        error: "Possible duplicate patient found",
        duplicateWarning: true,
        patients: firstNameMatches,
      },
      { status: 409 },
    );
  }

  const mrn = uhid;
  const patient = await prisma.$transaction(async (tx) => {
    return tx.patient.create({
      data: {
        mrn,
        uhid,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        dob: parsed.data.dob ? new Date(`${parsed.data.dob}T00:00:00.000Z`) : null,
        age: parsed.data.age,
        sex: parsed.data.gender || parsed.data.sex,
        phone: parsed.data.mobile,
        email: parsed.data.email || null,
        address: parsed.data.address,
        city: parsed.data.city,
        bloodGroup: parsed.data.bloodGroup,
      },
    });
  });
  await prisma.auditLog.create({
    data: {
      actorId: session.id,
      action: "PATIENT_CREATED",
      entityType: "Patient",
      entityId: patient.id,
      after: { mrn: patient.mrn, firstName: patient.firstName, phone: patient.phone },
    },
  });
  return NextResponse.json({ patient }, { status: 201 });
}
