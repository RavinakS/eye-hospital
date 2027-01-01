"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Role } from "@prisma/client";
import { LogoutButton } from "./LogoutButton";

type AppShellProps = {
  children: ReactNode;
  user: { name: string; email: string; role: Role };
};

const navigation: Array<{ label: string; href: string; roles: Role[] }> = [
  { label: "Dashboard", href: "/dashboard", roles: ["FRONT_OFFICE", "OPTOMETRIST", "DOCTOR", "COUNSELOR", "BILLING", "ADMIN"] },
  { label: "Front Office", href: "/front-office", roles: ["FRONT_OFFICE", "ADMIN"] },
  { label: "Clinical Queue", href: "/optometrist", roles: ["OPTOMETRIST", "ADMIN"] },
  { label: "Doctor Consultation", href: "/doctor", roles: ["DOCTOR", "ADMIN"] },
  { label: "Surgery Counseling", href: "/counselor", roles: ["COUNSELOR", "ADMIN"] },
  { label: "Billing", href: "/billing", roles: ["BILLING", "ADMIN"] },
  { label: "Admin Masters", href: "/admin", roles: ["ADMIN"] },
];

export function AppShell({ children, user }: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = navigation.filter((item) => item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-slate-100">
      <button
        type="button"
        aria-label="Open navigation"
        onClick={() => setOpen(true)}
        className="fixed left-4 top-4 z-40 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold shadow-sm md:hidden"
      >
        Menu
      </button>

      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/30 md:hidden"
        />
      )}

      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="border-b border-slate-200 px-5 py-5">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-700">Eye Hospital</p>
          <p className="mt-1 text-lg font-bold text-slate-900">EMR Console</p>
          <button type="button" aria-label="Close navigation" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded border border-slate-200 px-2 py-1 text-xs md:hidden">Close</button>
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label="Role navigation">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`block rounded-lg px-3 py-2.5 text-sm font-semibold ${active ? "bg-cyan-50 text-cyan-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500">{user.email}</p>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-cyan-700">{user.role}</p>
          <div className="mt-3"><LogoutButton /></div>
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 px-5 py-3 backdrop-blur md:px-8">
          <div className="flex h-8 items-center justify-end md:justify-between">
            <p className="hidden text-sm font-bold text-slate-800 md:block">
              {items.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.label || "Dashboard"}
            </p>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
