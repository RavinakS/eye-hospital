import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { FrontOfficeDashboard } from "./FrontOfficeDashboard";

export const instant = false;

export default async function FrontOfficePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "FRONT_OFFICE" && session.role !== "ADMIN") redirect("/dashboard");
  return <FrontOfficeDashboard />;
}
