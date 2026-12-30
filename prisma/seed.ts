import { PrismaClient, Role, BedCategory, EyeValue } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

type SeedData = {
  meta: { name: string };
  configuration: {
    billSeries: string;
    advanceSeries: string;
    maxDiscountPercentDefault: number;
  };
  complaints: Array<{ code: string; name: string; active: boolean }>;
  medicines: Array<{
    code: string;
    name: string;
    salt?: string;
    form: string;
    strength?: string;
    active: boolean;
  }>;
  services: Array<{
    code: string;
    name: string;
    department: string;
    category: string;
    type: string;
    eyeRelated: boolean;
    rateEditable: boolean;
    active: boolean;
    maxDiscountPct: number;
  }>;
  rateLists: Array<{
    serviceCode: string;
    bedCategory: keyof typeof BedCategory;
    branch: string;
    amountPaise: number;
  }>;
  surgeryPackages: Array<{
    code: string;
    name: string;
    operationType: string;
    eyeRelated: boolean;
    active: boolean;
    maxDiscountPct: number;
    rates: Array<{ bedCategory: keyof typeof BedCategory; amountPaise: number }>;
  }>;
  theatres: Array<{ code: string; name: string; active: boolean }>;
  anaesthesiaTypes: string[];
  payors: string[];
  paymentModes: string[];
  demoUsers: Array<{ email: string; name: string; role: keyof typeof Role }>;
};

async function main() {
  const seedPath = path.join(process.cwd(), "eye-emr-seed.json");
  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8")) as SeedData;

  await prisma.lookupValue.upsert({
    where: { type_code: { type: "CONFIG", code: "BILL_SERIES" } },
    update: { name: seed.configuration.billSeries, active: true, deletedAt: null },
    create: { type: "CONFIG", code: "BILL_SERIES", name: seed.configuration.billSeries },
  });
  await prisma.lookupValue.upsert({
    where: { type_code: { type: "CONFIG", code: "ADVANCE_SERIES" } },
    update: { name: seed.configuration.advanceSeries, active: true, deletedAt: null },
    create: { type: "CONFIG", code: "ADVANCE_SERIES", name: seed.configuration.advanceSeries },
  });

  for (const complaint of seed.complaints) {
    await prisma.complaint.upsert({
      where: { code: complaint.code },
      update: { name: complaint.name, active: complaint.active, deletedAt: null },
      create: complaint,
    });
  }

  for (const medicine of seed.medicines) {
    await prisma.medicine.upsert({
      where: { code: medicine.code },
      update: { ...medicine, deletedAt: null },
      create: medicine,
    });
  }

  for (const service of seed.services) {
    const saved = await prisma.service.upsert({
      where: { code: service.code },
      update: { ...service, deletedAt: null },
      create: service,
    });
    const matchingRates = seed.rateLists.filter((rate) => rate.serviceCode === service.code);
    for (const rate of matchingRates) {
      await prisma.serviceRate.upsert({
        where: {
          serviceId_bedCategory_branch: {
            serviceId: saved.id,
            bedCategory: rate.bedCategory as BedCategory,
            branch: rate.branch,
          },
        },
        update: { amountPaise: rate.amountPaise },
        create: {
          serviceId: saved.id,
          bedCategory: rate.bedCategory as BedCategory,
          branch: rate.branch,
          amountPaise: rate.amountPaise,
        },
      });
    }
  }

  for (const surgeryPackage of seed.surgeryPackages) {
    const saved = await prisma.surgeryPackage.upsert({
      where: { code: surgeryPackage.code },
      update: {
        name: surgeryPackage.name,
        operationType: surgeryPackage.operationType,
        eyeRelated: surgeryPackage.eyeRelated,
        maxDiscountPct: surgeryPackage.maxDiscountPct,
        active: surgeryPackage.active,
        deletedAt: null,
      },
      create: {
        code: surgeryPackage.code,
        name: surgeryPackage.name,
        operationType: surgeryPackage.operationType,
        eyeRelated: surgeryPackage.eyeRelated,
        maxDiscountPct: surgeryPackage.maxDiscountPct,
        active: surgeryPackage.active,
      },
    });
    for (const rate of surgeryPackage.rates) {
      await prisma.surgeryPackageRate.upsert({
        where: {
          surgeryPackageId_bedCategory: {
            surgeryPackageId: saved.id,
            bedCategory: rate.bedCategory as BedCategory,
          },
        },
        update: { amountPaise: rate.amountPaise },
        create: {
          surgeryPackageId: saved.id,
          bedCategory: rate.bedCategory as BedCategory,
          amountPaise: rate.amountPaise,
        },
      });
    }
  }

  for (const theatre of seed.theatres) {
    await prisma.theatre.upsert({
      where: { code: theatre.code },
      update: { name: theatre.name, active: theatre.active, deletedAt: null },
      create: theatre,
    });
  }

  for (const [type, values] of [
    ["ANAESTHESIA", seed.anaesthesiaTypes],
    ["PAYOR", seed.payors],
    ["PAYMENT_MODE", seed.paymentModes],
  ] as const) {
    for (const value of values) {
      await prisma.lookupValue.upsert({
        where: { type_code: { type, code: value } },
        update: { name: value, active: true, deletedAt: null },
        create: { type, code: value, name: value },
      });
    }
  }

  const password =
    process.env.DEMO_PASSWORD ||
    randomBytes(18).toString("base64").replace(/[^A-Za-z0-9]/g, "").slice(0, 24) + "!";
  const passwordHash = await bcrypt.hash(password, 12);
  for (const user of seed.demoUsers) {
    const existing = await prisma.user.findUnique({ where: { email: user.email } });
    if (existing) {
      await prisma.user.update({
        where: { email: user.email },
        data: { name: user.name, role: user.role as Role, active: true, deletedAt: null },
      });
    } else {
      await prisma.user.create({
        data: {
          email: user.email,
          name: user.name,
          role: user.role as Role,
          passwordHash,
        },
      });
    }
  }

  console.log(`Seeded ${seed.meta.name}`);
  console.log("Demo credential password:", password);
  console.log("Demo users:");
  for (const user of seed.demoUsers) console.log(`  ${user.role}: ${user.email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
