"use client";

import { useState } from "react";
import { useAgents, useAgentActivity } from "@/lib/hooks/useAgents";

export default function AgentActivityFeed() {
  const { data: agents = [] } = useAgents(true);
  const defaultId = agents[0]?.id ?? null;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const targetId = selectedId ?? defaultId;
  const { data: activities = [] } = useAgentActivity(targetId);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[13px] font-medium text-slate-700">에이전트 활동</div>
        {agents.length > 1 && (
          <select
            value={targetId ?? ""}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="rounded border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 focus:outline-none"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="py-6 text-center text-[12px] text-slate-400">
          {agents.length === 0
            ? "등록된 에이전트가 없습니다."
            : "최근 에이전트 활동이 없습니다."}
        </div>
      ) : (
        <ul className="space-y-2">
          {activities.slice(0, 5).map((act) => (
            <li key={act.id} className="flex items-center gap-2 text-[12px]">
              <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                {act.action}
              </span>
              <span className="flex-1 truncate text-slate-600">
                {(act.new_value?.message_preview as string) ??
                  (act.new_value?.name as string) ??
                  act.table_name}
              </span>
              <span className="shrink-0 text-[11px] text-slate-400">
                {new Date(act.created_at).toLocaleTimeString("ko-KR")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
