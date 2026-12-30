import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { BillingConsole } from "./BillingConsole";

export const instant = false;

export default async function BillingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "BILLING" && session.role !== "ADMIN") redirect("/dashboard");
  return <BillingConsole />;
}
