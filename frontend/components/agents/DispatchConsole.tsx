"use client";

import { useState } from "react";
import { useDispatchChat, type Agent } from "@/lib/hooks/useAgents";

interface Props {
  agent: Agent;
  onClose: () => void;
}

type Turn = { role: "user" | "agent"; text: string };

/** 응답 JSON에서 표시할 텍스트를 폭넓게 추출. */
function replyText(resp: Record<string, unknown> | null): string {
  if (!resp) return "(빈 응답)";
  for (const k of ["reply", "message", "response", "text", "content", "answer", "output"]) {
    const v = resp[k];
    if (typeof v === "string" && v) return v;
  }
  if (resp.error && typeof resp.error === "string") return `⚠ ${resp.error}`;
  return JSON.stringify(resp, null, 2);
}

export default function DispatchConsole({ agent, onClose }: Props) {
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const dispatch = useDispatchChat();

  async function send() {
    const msg = input.trim();
    if (!msg || dispatch.isPending) return;
    setTurns((t) => [...t, { role: "user", text: msg }]);
    setInput("");
    try {
      const out = await dispatch.mutateAsync({
        agentId: agent.id,
        message: msg,
        session_id: sessionId,
      });
      if (out.task?.session_id) setSessionId(out.task.session_id);
      setTurns((t) => [...t, { role: "agent", text: replyText(out.response) }]);
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        "파견 실패";
      setTurns((t) => [...t, { role: "agent", text: `⚠ ${detail}` }]);
    }
  }

  return (
    <div className="rounded-lg border border-violet-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[13px] font-medium text-slate-700">
          파견 콘솔 · {agent.name}
          {sessionId && (
            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
              session {sessionId.slice(0, 12)}
            </span>
          )}
        </div>
        <button onClick={onClose} className="text-[12px] text-slate-400 hover:text-slate-600">
          닫기
        </button>
      </div>

      <div className="mb-3 max-h-64 space-y-2 overflow-y-auto">
        {turns.length === 0 ? (
          <div className="py-6 text-center text-[12px] text-slate-400">
            메시지를 보내 Brain OS 에이전트에 업무를 파견하세요.
          </div>
        ) : (
          turns.map((t, i) => (
            <div key={i} className={t.role === "user" ? "text-right" : "text-left"}>
              <span
                className={`inline-block max-w-[80%] whitespace-pre-wrap rounded-lg px-3 py-1.5 text-[12px] ${
                  t.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                {t.text}
              </span>
            </div>
          ))
        )}
        {dispatch.isPending && (
          <div className="text-left text-[12px] text-slate-400">파견 중...</div>
        )}
      </div>

      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
          placeholder="메시지 입력 후 Enter"
          className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
        />
        <button
          onClick={send}
          disabled={dispatch.isPending || !input.trim()}
          className="rounded-md bg-violet-600 px-4 py-1.5 text-[13px] text-white hover:bg-violet-700 disabled:opacity-50"
        >
          파견
        </button>
      </div>
    </div>
  );
}
