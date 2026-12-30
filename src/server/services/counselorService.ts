import { prisma } from "@/lib/prisma";

export function parseDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export function isValidDateOnly(value: string) {
  const date = parseDate(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function nextWorkingDate() {
  const holidays = await prisma.lookupValue.findMany({
    where: { type: "HOLIDAY", active: true, deletedAt: null },
    select: { code: true },
  });
  const holidaySet = new Set(holidays.map((item) => item.code));
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + 1);
  while (true) {
    const day = date.getUTCDay();
    const code = date.toISOString().slice(0, 10);
    if (day !== 0 && !holidaySet.has(code)) return code;
    date.setUTCDate(date.getUTCDate() + 1);
  }
}

export async function validateSurgeryDate(value: string) {
  if (!isValidDateOnly(value)) throw new Error("INVALID_DATE");
  const date = parseDate(value);
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (date < today) throw new Error("PAST_SURGERY_DATE");
  if (date.getUTCDay() === 0) throw new Error("SURGERY_DATE_HOLIDAY");
  const holidays = await prisma.lookupValue.findMany({
    where: { type: "HOLIDAY", code: value, active: true, deletedAt: null },
  });
  if (holidays.length) throw new Error("SURGERY_DATE_HOLIDAY");
  return date;
}

export async function calculateEstimate(
  surgeryPackageId: string,
  bedCategory: "GENERAL" | "SEMI_PRIVATE" | "PRIVATE" | "SEMI_DELUXE" | "DELUXE",
  serviceIds: string[] = [],
  discountPct = 0,
) {
  const surgeryPackage = await prisma.surgeryPackage.findFirst({
    where: { id: surgeryPackageId, active: true, deletedAt: null },
    include: { rates: true },
  });
  if (!surgeryPackage) throw new Error("SURGERY_PACKAGE_NOT_FOUND");
  const packageRate = surgeryPackage.rates.find((rate) => rate.bedCategory === bedCategory);
  if (!packageRate) throw new Error("PACKAGE_RATE_NOT_FOUND");

  const services = await prisma.service.findMany({
    where: { id: { in: serviceIds }, active: true, deletedAt: null },
    include: { rates: { where: { bedCategory, branch: "MAIN" } } },
  });
  const serviceTotal = services.reduce((sum, service) => {
    const rate = service.rates[0]?.amountPaise || 0;
    return sum + rate;
  }, 0);
  const subtotal = packageRate.amountPaise + serviceTotal;
  const discount = Math.round((subtotal * discountPct) / 100);
  return {
    packagePaise: packageRate.amountPaise,
    servicePaise: serviceTotal,
    subtotalPaise: subtotal,
    discountPct,
    discountPaise: discount,
    estimatePaise: subtotal - discount,
    maxDiscountPct: surgeryPackage.maxDiscountPct,
  };
}
