import { redirect } from "next/navigation";
import { getSession } from "@/server/auth/session";
import { CounselorConsole } from "./CounselorConsole";

export const instant = false;

export default async function CounselorPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "COUNSELOR" && session.role !== "ADMIN") redirect("/dashboard");
  return <CounselorConsole />;
}
