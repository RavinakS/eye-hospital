import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { OptometristConsole } from "./OptometristConsole";

export const instant = false;

export default async function OptometristPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "OPTOMETRIST" && session.role !== "ADMIN") redirect("/dashboard");
  return <OptometristConsole />;
}
