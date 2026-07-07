"use client";

export default function MetricCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: "indigo" | "green" | "red" | "amber";
}) {
  const color =
    accent === "green"
      ? "text-green-700"
      : accent === "red"
      ? "text-red-600"
      : accent === "amber"
      ? "text-amber-600"
      : "text-indigo-700";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className={`mt-1 text-[22px] font-medium ${color}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-slate-400">{sub}</div>}
    </div>
  );
}
