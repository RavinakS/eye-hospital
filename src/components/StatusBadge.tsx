type StatusBadgeProps = {
  status: string;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const styles: Record<string, string> = {
    OPTOM: "bg-cyan-50 text-cyan-800",
    DOCTOR: "bg-violet-50 text-violet-800",
    COUNSELOR: "bg-amber-50 text-amber-800",
    BILLING: "bg-blue-50 text-blue-800",
    DONE: "bg-emerald-50 text-emerald-800",
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] ?? "bg-slate-100 text-slate-700"}`}>
      {status}
    </span>
  );
}
