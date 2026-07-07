"use client";

import { useEffect, useRef, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useAgents } from "@/lib/hooks/useAgents";

type ToolEvent = { type: "tool_use" | "tool_result"; name: string };
type Attachment = {
  kind: "url" | "file" | "image";
  name: string;
  previewUrl?: string; // 브라우저 미리보기(프록시 경유 상대경로)
  agentUrl: string; // 에이전트가 fetch 할 URL (URL 첨부면 그 URL 자체)
};
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  attachments?: Attachment[];
  toolEvents?: ToolEvent[];
  isStreaming?: boolean;
};

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api/v1";

type Target = "claude" | number;

function replyText(resp: Record<string, unknown> | null): string {
  if (!resp) return "(빈 응답)";
  for (const k of ["reply", "message", "response", "text", "content", "answer", "output"]) {
    const v = resp[k];
    if (typeof v === "string" && v) return v;
  }
  if (typeof resp.error === "string") return `⚠ ${resp.error}`;
  return JSON.stringify(resp, null, 2);
}

function token(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
}

function isImageName(name: string, contentType?: string): boolean {
  return (contentType ?? "").startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name);
}

export default function ChatPage() {
  const { selectedDbId } = useCurrentCompany();
  const { data: agents = [] } = useAgents(true);
  const brainosAgents = agents.filter((a) => a.agent_type === "BRAIN_OS" && a.is_active);

  const [target, setTarget] = useState<Target>("claude");
  const pickedRef = useRef(false);
  useEffect(() => {
    if (!pickedRef.current && brainosAgents.length > 0) setTarget(brainosAgents[0].id);
  }, [brainosAgents]);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Record<number, string>>({});
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [urlOpen, setUrlOpen] = useState(false);
  const [urlInput, setUrlInput] = useState("");

  const fileRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const isClaude = target === "claude";
  const blockedNoCompany = isClaude && selectedDbId === null;
  const targetName = isClaude
    ? "AI 비서 (급여·세무)"
    : brainosAgents.find((a) => a.id === target)?.name ?? "파견 에이전트";

  function switchTarget(t: Target) {
    pickedRef.current = true;
    setTarget(t);
    setMessages([]);
    setAttachments([]);
    setError(null);
  }

  async function uploadAndAttach(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        const res = await fetch(`${BASE_URL}/agents/chat/upload`, {
          method: "POST",
          headers: { ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
          body: fd,
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          throw new Error(d?.detail ?? `업로드 실패 (HTTP ${res.status})`);
        }
        const d = await res.json();
        setAttachments((prev) => [
          ...prev,
          {
            kind: isImageName(d.filename ?? "", d.content_type) ? "image" : "file",
            name: d.filename ?? "파일",
            previewUrl: d.preview_url,
            agentUrl: d.agent_url,
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "업로드 중 오류");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
      if (imageRef.current) imageRef.current.value = "";
    }
  }

  function addUrl() {
    const u = urlInput.trim();
    if (!u) return;
    const withProto = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    setAttachments((prev) => [...prev, { kind: "url", name: withProto, agentUrl: withProto, previewUrl: withProto }]);
    setUrlInput("");
    setUrlOpen(false);
  }

  function removeAttachment(i: number) {
    setAttachments((prev) => prev.filter((_, idx) => idx !== i));
  }

  function composeMessage(text: string, atts: Attachment[]): string {
    if (atts.length === 0) return text;
    const lines = atts.map((a) =>
      a.kind === "url" ? `- ${a.agentUrl}` : `- ${a.name}: ${a.agentUrl}`
    );
    return [text, "", "[첨부]", ...lines].filter((l) => l !== undefined).join("\n").trim();
  }

  async function sendMessage() {
    const text = input.trim();
    if ((!text && attachments.length === 0) || busy || uploading) return;
    if (blockedNoCompany) {
      setError("상단에서 업체를 선택하세요.");
      return;
    }
    setError(null);
    const atts = attachments;
    const composed = composeMessage(text, atts);
    setInput("");
    setAttachments([]);
    setMessages((prev) => [...prev, { role: "user", content: text, attachments: atts }]);

    if (isClaude) await sendToClaude(composed);
    else await sendToBrainos(target as number, composed);
  }

  async function sendToClaude(text: string) {
    setMessages((prev) => [...prev, { role: "assistant", content: "", isStreaming: true, toolEvents: [] }]);
    setBusy(true);
    try {
      const res = await fetch(`${BASE_URL}/agents/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
        body: JSON.stringify({ company_id: selectedDbId, message: text }),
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
            handleEvent(JSON.parse(part.slice(6)) as Record<string, unknown>);
          } catch {
            /* ignore */
          }
        }
      }
    } catch (err) {
      setError(`연결 오류: ${err instanceof Error ? err.message : String(err)}`);
      setMessages((prev) => prev.filter((m) => !m.isStreaming));
    } finally {
      setBusy(false);
      setMessages((prev) => prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)));
    }
  }

  async function sendToBrainos(agentId: number, text: string) {
    setMessages((prev) => [...prev, { role: "assistant", content: "", isStreaming: true }]);
    setBusy(true);
    try {
      const res = await fetch(`${BASE_URL}/agents/${agentId}/dispatch-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token() ? { Authorization: `Bearer ${token()}` } : {}) },
        body: JSON.stringify({ message: text, session_id: sessions[agentId] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.detail ?? `HTTP ${res.status}`);
      const sid = data?.task?.session_id as string | undefined;
      if (sid) setSessions((s) => ({ ...s, [agentId]: sid }));
      const reply = replyText(data?.response ?? null);
      setMessages((prev) => [...prev.slice(0, -1), { role: "assistant", content: reply }]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => [...prev.slice(0, -1), { role: "assistant", content: `⚠ 파견 오류: ${msg}` }]);
    } finally {
      setBusy(false);
    }
  }

  const handleEvent = (event: Record<string, unknown>) => {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (!last || last.role !== "assistant") return prev;
      const rest = prev.slice(0, -1);
      if (event.type === "text") return [...rest, { ...last, content: last.content + (event.text as string) }];
      if (event.type === "tool_use" || event.type === "tool_result")
        return [...rest, { ...last, toolEvents: [...(last.toolEvents ?? []), { type: event.type, name: event.name as string }] }];
      if (event.type === "error")
        return [...rest, { ...last, content: `오류: ${event.error as string}`, isStreaming: false }];
      return prev;
    });
  };

  return (
    <div className="flex h-[calc(100vh-9rem)] flex-col">
      {/* 대화 상대 선택 */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <span className="text-[12px] text-slate-400">대화 상대</span>
        <button
          onClick={() => switchTarget("claude")}
          className={`rounded-full px-3 py-1 text-[12px] font-medium ${
            isClaude ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          🧮 AI 비서 (급여·세무)
        </button>
        {brainosAgents.map((a) => (
          <button
            key={a.id}
            onClick={() => switchTarget(a.id)}
            className={`rounded-full px-3 py-1 text-[12px] font-medium ${
              target === a.id ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            🧠 {a.name}
          </button>
        ))}
        {brainosAgents.length === 0 && (
          <a href="/settings/ai-registration" className="text-[12px] text-indigo-600 hover:underline">
            + 파견 에이전트 연동
          </a>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto pb-4">
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-center text-[13px] text-slate-400">
            {blockedNoCompany
              ? "상단에서 사업체를 선택하면 채팅을 시작할 수 있습니다."
              : `${targetName}와(과) 대화를 시작하세요.`}
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[78%] rounded-xl px-4 py-2.5 text-[13px] ${
                msg.role === "user" ? "bg-indigo-600 text-white" : "border border-slate-200 bg-white text-slate-800"
              }`}
            >
              {msg.toolEvents && msg.toolEvents.length > 0 && (
                <div className="mb-2 space-y-1">
                  {msg.toolEvents.map((te, j) => (
                    <div key={j} className="flex items-center gap-1 text-[10px] text-slate-400">
                      <span
                        className={`rounded px-1 py-0.5 font-mono ${
                          te.type === "tool_use" ? "bg-amber-50 text-amber-600" : "bg-green-50 text-green-600"
                        }`}
                      >
                        {te.type === "tool_use" ? "CALL" : "DONE"}
                      </span>
                      {te.name}
                    </div>
                  ))}
                </div>
              )}
              {msg.content && (
                <div className="whitespace-pre-wrap">
                  {msg.content}
                  {msg.isStreaming && <span className="ml-1 inline-block h-3 w-1 animate-pulse bg-current align-middle" />}
                </div>
              )}
              {!msg.content && msg.isStreaming && (
                <span className="inline-block h-3 w-1 animate-pulse bg-current align-middle" />
              )}
              {/* 첨부 표시 */}
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {msg.attachments.map((a, j) =>
                    a.kind === "image" ? (
                      <a key={j} href={a.previewUrl} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={a.previewUrl} alt={a.name} className="max-h-40 rounded-lg border border-white/20" />
                      </a>
                    ) : (
                      <a
                        key={j}
                        href={a.previewUrl ?? a.agentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`max-w-[200px] truncate rounded-md px-2 py-1 text-[11px] ${
                          msg.role === "user" ? "bg-indigo-500/60 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {a.kind === "url" ? "🔗" : "📎"} {a.name}
                      </a>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-slate-200 bg-white pt-3">
        {error && <p className="mb-2 text-[12px] text-red-600">{error}</p>}

        {/* 첨부 대기 목록 */}
        {(attachments.length > 0 || uploading) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {attachments.map((a, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
              >
                {a.kind === "image" ? "🖼" : a.kind === "url" ? "🔗" : "📎"}
                <span className="max-w-[160px] truncate">{a.name}</span>
                <button onClick={() => removeAttachment(i)} className="text-slate-400 hover:text-red-500">✕</button>
              </span>
            ))}
            {uploading && <span className="text-[11px] text-slate-400">업로드 중...</span>}
          </div>
        )}

        {/* URL 입력 줄 */}
        {urlOpen && (
          <div className="mb-2 flex gap-2">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addUrl())}
              placeholder="https://example.com/page"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-[12px] focus:border-indigo-500 focus:outline-none"
            />
            <button onClick={addUrl} className="rounded-md bg-slate-700 px-3 py-1.5 text-[12px] text-white hover:bg-slate-800">
              추가
            </button>
          </div>
        )}

        {/* 첨부 아이콘 줄 */}
        <div className="mb-2 flex items-center gap-2">
          <button
            onClick={() => setUrlOpen((v) => !v)}
            title="URL 첨부"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-[14px] hover:bg-slate-50"
          >
            🔗
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            title="파일 첨부"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-[14px] hover:bg-slate-50"
          >
            📎
          </button>
          <button
            onClick={() => imageRef.current?.click()}
            title="이미지 첨부"
            className="rounded-lg border border-slate-300 px-2.5 py-2 text-[14px] hover:bg-slate-50"
          >
            🖼
          </button>
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => uploadAndAttach(e.target.files)} />
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => uploadAndAttach(e.target.files)}
          />
        </div>

        {/* 메시지 입력(3줄) + 전송 */}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            rows={3}
            placeholder={
              blockedNoCompany
                ? "사업체를 먼저 선택하세요"
                : `${targetName}에게 메시지...  (Enter 전송, Shift+Enter 줄바꿈)`
            }
            disabled={busy || blockedNoCompany}
            className="flex-1 resize-none rounded-lg border border-slate-300 px-4 py-2.5 text-[13px] leading-relaxed focus:border-indigo-500 focus:outline-none disabled:bg-slate-50"
          />
          <button
            onClick={sendMessage}
            disabled={busy || uploading || (!input.trim() && attachments.length === 0) || blockedNoCompany}
            className="h-[44px] shrink-0 rounded-lg bg-indigo-600 px-5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy ? "..." : "전송"}
          </button>
        </div>
      </div>
    </div>
  );
}
