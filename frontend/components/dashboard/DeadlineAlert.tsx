"use client";

import { type Alert } from "@/lib/hooks/useDashboard";

const LEVEL_STYLE: Record<string, string> = {
  "D-1": "bg-red-50 text-red-700 border-red-200",
  "D-3": "bg-amber-50 text-amber-700 border-amber-200",
  "D-7": "bg-indigo-50 text-indigo-700 border-indigo-200",
};

export default function DeadlineAlert({ alerts }: { alerts: Alert[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 text-[13px] font-medium text-slate-700">세무 마감 경고</div>
      {alerts.length === 0 ? (
        <div className="py-6 text-center text-[12px] text-slate-400">
          임박한 마감(D-7 이내)이 없습니다.
        </div>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => (
            <li
              key={a.id}
              className={`flex items-center justify-between rounded-md border px-3 py-2 text-[12px] ${
                LEVEL_STYLE[a.alert_level] ?? "bg-slate-50 text-slate-600 border-slate-200"
              }`}
            >
              <span>
                <span className="font-medium">{a.alert_level}</span> · {a.notes ?? a.schedule_type}
              </span>
              <span className="text-[11px]">
                {a.due_date} (D-{a.days_left})
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
