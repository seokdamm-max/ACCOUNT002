"use client";

import { useState } from "react";
import { useAgents, useDeleteAgent, useAgentActivity } from "@/lib/hooks/useAgents";
import AgentCard from "@/components/agents/AgentCard";
import AgentRegisterModal from "@/components/agents/AgentRegisterModal";
import BrainOSConnectModal from "@/components/agents/BrainOSConnectModal";
import DispatchConsole from "@/components/agents/DispatchConsole";
import DispatchTaskTable from "@/components/agents/DispatchTaskTable";

export default function AiRegistrationPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [brainosOpen, setBrainosOpen] = useState(false);
  const [activityAgentId, setActivityAgentId] = useState<number | null>(null);
  const [dispatchAgentId, setDispatchAgentId] = useState<number | null>(null);

  const { data: agents = [], isLoading } = useAgents();
  const deactivate = useDeleteAgent();
  const { data: activities = [] } = useAgentActivity(activityAgentId);

  const active = agents.filter((a) => a.is_active);
  const inactive = agents.filter((a) => !a.is_active);
  const dispatchAgent = agents.find((a) => a.id === dispatchAgentId) ?? null;

  const toggleActivity = (id: number) =>
    setActivityAgentId((prev) => (prev === id ? null : id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-slate-500">
          활성 {active.length}개 · 비활성 {inactive.length}개
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setBrainosOpen(true)}
            className="rounded-md border border-violet-300 bg-violet-50 px-4 py-1.5 text-[13px] text-violet-700 hover:bg-violet-100"
          >
            🧠 Brain OS 연동
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700"
          >
            AI 등록
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중...</div>
      ) : agents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">
          연결된 AI가 없습니다.
          <br />
          <button
            onClick={() => setBrainosOpen(true)}
            className="mt-2 text-indigo-600 hover:underline"
          >
            Brain OS 에이전트 연동하기
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              onDeactivate={(id) => deactivate.mutate(id)}
              onViewActivity={toggleActivity}
              onDispatch={(id) => setDispatchAgentId(id)}
            />
          ))}
        </div>
      )}

      {dispatchAgent && (
        <DispatchConsole agent={dispatchAgent} onClose={() => setDispatchAgentId(null)} />
      )}

      {activityAgentId !== null && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[13px] font-medium text-slate-700">
              AI #{activityAgentId} 활동 이력
            </div>
            <button
              onClick={() => setActivityAgentId(null)}
              className="text-[12px] text-slate-400 hover:text-slate-600"
            >
              닫기
            </button>
          </div>
          {activities.length === 0 ? (
            <div className="py-4 text-center text-[12px] text-slate-400">활동 이력이 없습니다.</div>
          ) : (
            <ul className="space-y-2">
              {activities.map((act) => (
                <li key={act.id} className="flex items-start gap-3 text-[12px]">
                  <span className="mt-0.5 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                    {act.action}
                  </span>
                  <span className="flex-1 text-slate-600">
                    {(act.new_value?.summary as string) ??
                      (act.new_value?.message_preview as string) ??
                      act.table_name}
                  </span>
                  <span className="shrink-0 text-slate-400">
                    {new Date(act.created_at).toLocaleString("ko-KR")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <DispatchTaskTable agents={agents} />

      <AgentRegisterModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <BrainOSConnectModal open={brainosOpen} onClose={() => setBrainosOpen(false)} />
    </div>
  );
}
