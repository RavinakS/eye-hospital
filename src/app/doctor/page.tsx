import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { DoctorConsole } from "./DoctorConsole";

export const instant = false;

export default async function DoctorPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "DOCTOR" && session.role !== "ADMIN") redirect("/dashboard");
  return <DoctorConsole />;
}
