"use client";

import { useEffect, useRef, useState } from "react";
import { useAgents } from "@/lib/hooks/useAgents";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api/v1";

export type ChatMsg = { role: "user" | "assistant"; content: string; streaming?: boolean };
export type ChatTarget = "claude" | number; // number = Brain OS 파견 에이전트 id

function token(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
}

function replyText(resp: Record<string, unknown> | null): string {
  if (!resp) return "(빈 응답)";
  for (const k of ["reply", "message", "response", "text", "content", "answer", "output"]) {
    const v = resp[k];
    if (typeof v === "string" && v) return v;
  }
  if (typeof resp.error === "string") return `⚠ ${resp.error}`;
  return JSON.stringify(resp);
}

/** Claude 내장 비서 / Brain OS 파견 에이전트와의 대화 로직(전송·세션·메시지). */
export function useChat(companyId?: number | null) {
  const { data: agents = [] } = useAgents(true);
  const brainos = agents.filter((a) => a.agent_type === "BRAIN_OS" && a.is_active);

  const [target, setTarget] = useState<ChatTarget>("claude");
  const picked = useRef(false);
  useEffect(() => {
    if (!picked.current && brainos.length > 0) setTarget(brainos[0].id);
  }, [brainos]);

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const sessions = useRef<Record<number, string>>({});
  const isClaude = target === "claude";

  function chooseTarget(t: ChatTarget) {
    picked.current = true;
    setTarget(t);
    setMessages([]);
  }

  // 마지막 assistant 메시지 갱신
  const setLast = (updater: (m: ChatMsg) => ChatMsg) =>
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (!last || last.role !== "assistant") return prev;
      return [...prev.slice(0, -1), updater(last)];
    });

  async function send(text: string, opts?: { context?: string }) {
    const t = text.trim();
    if (!t || busy) return;
    const composed = opts?.context ? `${opts.context}\n\n${t}` : t;
    setMessages((m) => [...m, { role: "user", content: t }, { role: "assistant", content: "", streaming: true }]);
    setBusy(true);
    try {
      if (isClaude) {
        if (companyId == null) {
          setLast(() => ({ role: "assistant", content: "⚠ 상단에서 업체를 선택하세요." }));
          return;
        }
        const res = await fetch(`${BASE_URL}/agents/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
          body: JSON.stringify({ company_id: companyId, message: composed }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const reader = res.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() ?? "";
          for (const part of parts) {
            if (!part.startsWith("data: ")) continue;
            try {
              const ev = JSON.parse(part.slice(6)) as Record<string, unknown>;
              if (ev.type === "text") setLast((m) => ({ ...m, content: m.content + (ev.text as string) }));
              else if (ev.type === "error") setLast((m) => ({ ...m, content: `오류: ${ev.error as string}` }));
            } catch {
              /* ignore */
            }
          }
        }
      } else {
        const id = target as number;
        const res = await fetch(`${BASE_URL}/agents/${id}/dispatch-chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
          body: JSON.stringify({ message: composed, session_id: sessions.current[id] }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.detail ?? `HTTP ${res.status}`);
        const sid = data?.task?.session_id as string | undefined;
        if (sid) sessions.current[id] = sid;
        setLast(() => ({ role: "assistant", content: replyText(data?.response ?? null) }));
      }
    } catch (err) {
      setLast(() => ({ role: "assistant", content: `⚠ 오류: ${err instanceof Error ? err.message : String(err)}` }));
    } finally {
      setBusy(false);
      setLast((m) => ({ ...m, streaming: false }));
    }
  }

  const targetName = isClaude
    ? "AI 비서 (급여·세무)"
    : brainos.find((a) => a.id === target)?.name ?? "파견 에이전트";

  return { brainos, target, chooseTarget, isClaude, targetName, messages, busy, send };
}
