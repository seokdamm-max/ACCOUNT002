"use client";

import { useDispatchTasks, useRefreshDispatchTask, type Agent } from "@/lib/hooks/useAgents";

const STATUS_STYLE: Record<string, string> = {
  COMPLETED: "bg-green-100 text-green-700",
  DISPATCHED: "bg-blue-100 text-blue-700",
  ERROR: "bg-red-100 text-red-700",
};

export default function DispatchTaskTable({ agents }: { agents: Agent[] }) {
  const { data: tasks = [], isLoading } = useDispatchTasks();
  const refresh = useRefreshDispatchTask();

  const nameOf = (id: number) => agents.find((a) => a.id === id)?.name ?? `#${id}`;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 text-[13px] font-medium text-slate-700">파견 이력 / 태스크 상태</div>
      {isLoading ? (
        <div className="py-6 text-center text-[12px] text-slate-400">불러오는 중...</div>
      ) : tasks.length === 0 ? (
        <div className="py-6 text-center text-[12px] text-slate-400">파견 이력이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-[12px]">
            <thead>
              <tr className="border-b border-slate-100 text-left text-slate-400">
                <th className="px-2 py-1.5 font-medium">에이전트</th>
                <th className="px-2 py-1.5 font-medium">메시지</th>
                <th className="px-2 py-1.5 font-medium">상태</th>
                <th className="px-2 py-1.5 font-medium">시각</th>
                <th className="px-2 py-1.5 font-medium text-right">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td className="px-2 py-1.5 text-slate-700">{nameOf(t.agent_id)}</td>
                  <td className="max-w-[220px] truncate px-2 py-1.5 text-slate-600">{t.message}</td>
                  <td className="px-2 py-1.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        STATUS_STYLE[t.status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-slate-400">
                    {new Date(t.created_at).toLocaleString("ko-KR")}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {t.brainos_task_id && (
                      <button
                        onClick={() => refresh.mutate(t.id)}
                        disabled={refresh.isPending}
                        className="text-[11px] text-indigo-600 hover:underline disabled:opacity-50"
                      >
                        상태 새로고침
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
