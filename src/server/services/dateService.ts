export const BUSINESS_TIME_ZONE = process.env.BUSINESS_TIME_ZONE || "Asia/Kolkata";

function localDateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

function utcInstantForLocalMidnight(year: number, month: number, day: number, timeZone: string) {
  let candidate = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  for (let index = 0; index < 8; index++) {
    const local = localDateParts(new Date(candidate), timeZone);
    const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, 0, 0, 0, 0);
    const desiredAsUtc = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    const correction = localAsUtc - desiredAsUtc;
    candidate -= correction;
  }
  return new Date(candidate);
}

export function businessDayRange(date = new Date(), timeZone = BUSINESS_TIME_ZONE) {
  const local = localDateParts(date, timeZone);
  const start = utcInstantForLocalMidnight(local.year, local.month, local.day, timeZone);
  const nextLocalDate = new Date(Date.UTC(local.year, local.month - 1, local.day + 1, 0, 0, 0, 0));
  const next = localDateParts(nextLocalDate, "UTC");
  const end = utcInstantForLocalMidnight(next.year, next.month, next.day, timeZone);
  const nextVisitDate = new Date(`${next.year}-${String(next.month).padStart(2, "0")}-${String(next.day).padStart(2, "0")}T00:00:00.000Z`);
  const visitDateStart = new Date(`${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}T00:00:00.000Z`);
  return { start, end, visitDateStart, visitDateEnd: nextVisitDate };
}
