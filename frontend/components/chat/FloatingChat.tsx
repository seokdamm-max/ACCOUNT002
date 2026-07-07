"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useChat } from "@/lib/hooks/useChat";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";

const PAGE_LABEL: Record<string, string> = {
  "/dashboard": "대시보드",
  "/employees": "직원 관리",
  "/payroll": "급여 관리",
  "/tax-invoices": "세금계산서",
  "/bank-import": "통장·카드",
  "/tax-calendar": "세무 캘린더",
  "/reports": "재무제표",
  "/fund": "자금일보",
  "/chat": "AI 채팅",
};

export default function FloatingChat() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { selectedDbId, companyName } = useCurrentCompany();
  const { brainos, target, chooseTarget, isClaude, targetName, messages, busy, send } =
    useChat(selectedDbId);
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const pageLabel =
    Object.entries(PAGE_LABEL).find(([k]) => pathname.startsWith(k))?.[1] ?? "화면";
  const context = `[맥락] 업체: ${companyName}, 현재 화면: ${pageLabel}. 회계 기장을 도와줘.`;

  function submit() {
    const t = input.trim();
    if (!t || busy) return;
    send(t, { context });
    setInput("");
  }

  return (
    <>
      {/* 플로팅 버튼 */}
      <button
        onClick={() => setOpen((o) => !o)}
        title="AI 기장 도우미"
        className="fixed bottom-5 right-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600 text-xl text-white shadow-lg hover:bg-indigo-700"
      >
        {open ? "✕" : "💬"}
      </button>

      {open && (
        <div className="fixed bottom-20 right-5 z-40 flex h-[480px] w-[360px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          {/* 헤더 */}
          <div className="border-b border-slate-200 px-3 py-2">
            <div className="mb-1 text-[13px] font-semibold text-slate-800">AI 기장 도우미</div>
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => chooseTarget("claude")}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  isClaude ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                🧮 AI 비서
              </button>
              {brainos.map((a) => (
                <button
                  key={a.id}
                  onClick={() => chooseTarget(a.id)}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    target === a.id ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  🧠 {a.name}
                </button>
              ))}
            </div>
          </div>

          {/* 메시지 */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {messages.length === 0 && (
              <div className="mt-6 text-center text-[12px] text-slate-400">
                {pageLabel} 작업을 {targetName}에게 물어보세요.
                <br />
                (현재 업체: {companyName})
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-2.5 py-1.5 text-[12px] ${
                    m.role === "user" ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {m.content || (m.streaming ? "..." : "")}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* 입력 */}
          <div className="border-t border-slate-200 p-2">
            <div className="flex items-end gap-1.5">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={3}
                placeholder="메시지... (Enter 전송)"
                className="flex-1 resize-none rounded-md border border-slate-300 px-2 py-1.5 text-[12px] focus:border-indigo-500 focus:outline-none"
              />
              <button
                onClick={submit}
                disabled={busy || !input.trim()}
                className="h-[34px] shrink-0 rounded-md bg-indigo-600 px-3 text-[12px] text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy ? "..." : "전송"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
