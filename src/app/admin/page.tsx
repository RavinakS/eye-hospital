import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { AdminConsole } from "./AdminConsole";

export const instant = false;

export default async function AdminPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "ADMIN") redirect("/dashboard");
  return <AdminConsole />;
}
