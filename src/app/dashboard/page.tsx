import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/server/auth/session";
import { todayVisitDate } from "@/server/services/visitService";
import { businessDayRange } from "@/server/services/dateService";

export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const today = todayVisitDate();
  const { start, end } = businessDayRange();
  let cards: Array<{ label: string; value: number; href?: string }> = [];
  let operationalText = "";

  if (session.role === "FRONT_OFFICE") {
    const [todayVisits, optom, doctor, counselor, billingStage, done, registrations] = await Promise.all([
      prisma.visit.count({ where: { visitDate: today, deletedAt: null } }),
      prisma.visit.count({ where: { visitDate: today, stage: "OPTOM", deletedAt: null } }),
      prisma.visit.count({ where: { visitDate: today, stage: "DOCTOR", deletedAt: null } }),
      prisma.visit.count({ where: { visitDate: today, stage: "COUNSELOR", deletedAt: null } }),
      prisma.visit.count({ where: { visitDate: today, stage: "BILLING", deletedAt: null } }),
      prisma.visit.count({ where: { visitDate: today, stage: "DONE", deletedAt: null } }),
      prisma.patient.count({ where: { deletedAt: null, createdAt: { gte: start, lt: end } } }),
    ]);
    cards = [
      { label: "Today's visits", value: todayVisits, href: "/front-office" },
      { label: "Today's registrations", value: registrations, href: "/front-office" },
      { label: "OPTOM", value: optom, href: "/front-office" },
      { label: "DOCTOR", value: doctor, href: "/front-office" },
      { label: "COUNSELOR", value: counselor, href: "/front-office" },
      { label: "BILLING", value: billingStage, href: "/front-office" },
      { label: "DONE", value: done, href: "/front-office" },
    ];
    operationalText = "Patient registration and today's OPD queue are ready for Front Office operations.";
  } else if (session.role === "OPTOMETRIST") {
    const [pending, completedToday] = await Promise.all([
      prisma.visit.count({ where: { stage: "OPTOM", visitDate: today, deletedAt: null } }),
      prisma.optometryExamination.count({ where: { lockedAt: { not: null, gte: start, lt: end } } }),
    ]);
    cards = [
      { label: "Pending examinations", value: pending, href: "/optometrist" },
      { label: "Completed today", value: completedToday, href: "/optometrist" },
    ];
    operationalText = "The clinical queue shows patients currently waiting for optometry examination.";
  } else if (session.role === "DOCTOR") {
    const owner = { doctorId: session.id };
    const [pending, signedToday] = await Promise.all([
      prisma.visit.count({ where: { ...owner, stage: "DOCTOR", visitDate: today, deletedAt: null } }),
      prisma.visit.count({ where: { ...owner, consultationStatus: "SIGNED", signedAt: { gte: start, lt: end }, deletedAt: null } }),
    ]);
    cards = [
      { label: "Pending consultations", value: pending, href: "/doctor" },
      { label: "Signed today", value: signedToday, href: "/doctor" },
    ];
    operationalText = "Only visits assigned to your doctor account appear in the consultation queue.";
  } else if (session.role === "COUNSELOR") {
    const [pending, confirmed] = await Promise.all([
      prisma.surgeryBooking.count({ where: { status: "PENDING", deletedAt: null } }),
      prisma.surgeryBooking.count({ where: { status: "CONFIRMED", deletedAt: null } }),
    ]);
    cards = [
      { label: "Pending surgeries", value: pending, href: "/counselor" },
      { label: "Confirmed surgeries", value: confirmed, href: "/counselor" },
    ];
    operationalText = "Review signed surgery advice and manage pending or confirmed OT bookings.";
  } else if (session.role === "BILLING") {
    const [pending, billsToday, advancesToday, availableAdvances] = await Promise.all([
      prisma.bill.count({ where: { status: "DRAFT", deletedAt: null } }),
      prisma.bill.count({ where: { status: "SAVED", finalizedAt: { gte: start, lt: end }, deletedAt: null } }),
      prisma.advanceReceipt.count({ where: { createdAt: { gte: start, lt: end }, deletedAt: null } }),
      prisma.advanceReceipt.count({ where: { status: { in: ["AVAILABLE", "PARTIALLY_USED"] }, deletedAt: null } }),
    ]);
    cards = [
      { label: "Pending bills", value: pending, href: "/billing" },
      { label: "Bills saved today", value: billsToday, href: "/billing" },
      { label: "Today's advances", value: advancesToday, href: "/billing" },
      { label: "Available advances", value: availableAdvances, href: "/billing" },
    ];
    operationalText = "Billing is ready for signed visits, advance adjustments and final payment.";
  } else {
    const [activeServices, complaints, medicines, rates] = await Promise.all([
      prisma.service.count({ where: { active: true, deletedAt: null } }),
      prisma.complaint.count({ where: { active: true, deletedAt: null } }),
      prisma.medicine.count({ where: { active: true, deletedAt: null } }),
      prisma.serviceRate.count(),
    ]);
    cards = [
      { label: "Active services", value: activeServices, href: "/admin" },
      { label: "Complaints / medicines", value: complaints + medicines, href: "/admin" },
      { label: "Service rates", value: rates, href: "/admin" },
    ];
    operationalText = "Master-data and rate-list status are available for administration.";
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-6 md:px-8">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-700">Operational dashboard</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">{session.role.replace("_", " ")} Dashboard</h1>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          card.href ? (
            <Link key={card.label} href={card.href} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-cyan-300">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
            </Link>
          ) : (
            <article key={card.label} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">{card.label}</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
            </article>
          )
        ))}
      </div>

      <article className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Operational status</h2>
        <p className="mt-2 text-sm text-slate-600">{operationalText}</p>
      </article>
    </main>
  );
}
