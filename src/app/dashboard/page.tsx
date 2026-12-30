import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/lib/prisma";
import { todayVisitDate } from "@/server/services/visitService";
import { LogoutButton } from "@/components/LogoutButton";

export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const today = todayVisitDate();
  const [queued, todayVisits] = await Promise.all([
    prisma.visit.count({ where: { visitDate: today, stage: { not: "DONE" }, deletedAt: null } }),
    prisma.visit.count({ where: { visitDate: today, deletedAt: null } }),
  ]);

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-700">Eye Hospital EMR</p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{session.role} Dashboard</h1>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold text-slate-900">{session.name}</p>
            <p className="text-slate-500">{session.email}</p>
          </div>
          <LogoutButton />
        </div>
      </header>
      <div className="flex">
        <aside className="min-h-[calc(100vh-73px)] w-56 border-r border-slate-200 bg-white p-4">
          <nav className="space-y-1 text-sm">
            <a href="/dashboard" className="block rounded-lg bg-cyan-50 px-3 py-2 font-semibold text-cyan-800">Dashboard</a>
            {["FRONT_OFFICE", "ADMIN"].includes(session.role) && (
              <a href="/front-office" className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50">Patient registration</a>
            )}
            {["OPTOMETRIST", "DOCTOR", "ADMIN"].includes(session.role) && (
              <span className="block rounded-lg px-3 py-2 text-slate-500">Clinical queue</span>
            )}
            {["COUNSELOR", "DOCTOR", "ADMIN"].includes(session.role) && (
              <a href="/counselor" className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50">Surgery counseling</a>
            )}
            {["BILLING", "ADMIN"].includes(session.role) && (
              <a href="/billing" className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50">Billing</a>
            )}
          </nav>
        </aside>
        <section className="flex-1 p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Visits today</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{todayVisits}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm text-slate-500">Active queue</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{queued}</p>
            </article>
          </div>
          <article className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold text-slate-900">Foundation status</h2>
            <p className="mt-2 text-sm text-slate-600">
              Authentication and the patient/visit API are available. Clinical workflow screens are the next implementation phase.
            </p>
          </article>
        </section>
      </div>
    </main>
  );
}
