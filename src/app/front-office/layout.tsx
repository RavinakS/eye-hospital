import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { getSession } from "@/server/auth/session";

export default async function FrontOfficeLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "FRONT_OFFICE" && session.role !== "ADMIN") redirect("/dashboard");
  return <AppShell user={session}>{children}</AppShell>;
}
