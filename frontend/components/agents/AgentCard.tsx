"use client";

import { type Agent } from "@/lib/hooks/useAgents";
import { AUTH_COLORS, AUTH_LABELS, getProvider } from "@/constants/aiProviders";

interface Props {
  agent: Agent;
  onDeactivate?: (id: number) => void;
  onViewActivity?: (id: number) => void;
  onDispatch?: (id: number) => void;
}

export default function AgentCard({ agent, onDeactivate, onViewActivity, onDispatch }: Props) {
  const tasks = agent.capabilities?.tasks ?? [];
  const providerDef = agent.provider ? getProvider(agent.provider) : null;
  const authType = (agent.auth_type ?? "API_KEY") as keyof typeof AUTH_LABELS;

  return (
    <div
      className={`rounded-lg border border-slate-200 bg-white p-4 transition-opacity ${
        !agent.is_active ? "opacity-50" : ""
      }`}
    >
      <div className="mb-2 flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {providerDef && (
              <span className="text-base leading-none">{providerDef.icon}</span>
            )}
            <div className="truncate text-[14px] font-medium text-slate-800">{agent.name}</div>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {/* 공급업체 배지 */}
            <span className="rounded px-2 py-0.5 text-[10px] font-medium bg-slate-100 text-slate-600">
              {providerDef?.shortName ?? agent.agent_type}
            </span>
            {/* 연결방법 배지 */}
            <span
              className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                AUTH_COLORS[authType] ?? "bg-gray-100 text-gray-600"
              }`}
            >
              {AUTH_LABELS[authType] ?? authType}
            </span>
          </div>
        </div>
        <div
          className={`mt-1 ml-2 h-2 w-2 shrink-0 rounded-full ${
            agent.is_active ? "bg-green-400" : "bg-slate-300"
          }`}
        />
      </div>

      {agent.model_name && (
        <div className="mb-1 text-[11px] text-slate-500">모델: {agent.model_name}</div>
      )}
      {agent.api_endpoint && (
        <div className="mb-2 truncate text-[11px] text-slate-400">{agent.api_endpoint}</div>
      )}

      {tasks.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1">
          {tasks.map((t) => (
            <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={() => onViewActivity?.(agent.id)}
          className="text-[11px] text-indigo-600 hover:underline"
        >
          활동 이력
        </button>
        {onDispatch && agent.is_active && agent.agent_type === "BRAIN_OS" && (
          <button
            onClick={() => onDispatch(agent.id)}
            className="rounded bg-violet-600 px-2 py-0.5 text-[11px] text-white hover:bg-violet-700"
          >
            파견
          </button>
        )}
        {agent.is_active && (
          <button
            onClick={() => {
              if (confirm(`"${agent.name}" 연결을 해제하시겠습니까?`)) {
                onDeactivate?.(agent.id);
              }
            }}
            className="ml-auto text-[11px] text-red-500 hover:underline"
          >
            해제
          </button>
        )}
      </div>
    </div>
  );
}
