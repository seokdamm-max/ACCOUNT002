"use client";

import { useState } from "react";
import { useBrainosList, useBrainosImport, type BrainosAgent } from "@/lib/hooks/useAgents";

interface Props {
  open: boolean;
  onClose: () => void;
}

const DEFAULT_BASE = "http://localhost:8011";

function remoteId(a: BrainosAgent): string {
  return String(a.agent_id ?? a.id ?? "");
}
function remoteName(a: BrainosAgent): string {
  return String(a.name ?? a.role ?? remoteId(a) ?? "(이름 없음)");
}

export default function BrainOSConnectModal({ open, onClose }: Props) {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_BASE);
  const [token, setToken] = useState("");
  const [agents, setAgents] = useState<BrainosAgent[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  const list = useBrainosList();
  const importMut = useBrainosImport();

  if (!open) return null;

  const reset = () => {
    setAgents([]);
    setSelected({});
    setError("");
  };

  async function handleLoad() {
    setError("");
    reset();
    try {
      const data = await list.mutateAsync({ base_url: baseUrl.trim(), token: token.trim() });
      setAgents(data);
      if (data.length === 0) setError("파견 가능한 에이전트가 없습니다.");
    } catch (err: unknown) {
      setError(errMsg(err) ?? "목록을 불러오지 못했습니다.");
    }
  }

  async function handleImport() {
    const picked = agents.filter((a) => selected[remoteId(a)]);
    if (picked.length === 0) {
      setError("등록할 에이전트를 선택하세요.");
      return;
    }
    setError("");
    try {
      await importMut.mutateAsync({
        base_url: baseUrl.trim(),
        token: token.trim(),
        agents: picked.map((a) => ({
          agent_id: remoteId(a),
          name: remoteName(a),
          role: a.role ? String(a.role) : undefined,
          meta: a,
        })),
      });
      handleClose();
    } catch (err: unknown) {
      setError(errMsg(err) ?? "등록 중 오류가 발생했습니다.");
    }
  }

  function handleClose() {
    reset();
    setToken("");
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">Brain OS 에이전트 연동</h2>
          <button onClick={handleClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-slate-700">Brain OS 주소</label>
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder={DEFAULT_BASE}
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-slate-700">Bearer 토큰</label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder="Brain OS 액세스 토큰"
            />
            <p className="mt-0.5 text-[11px] text-slate-400">저장 시 AES 암호화됩니다.</p>
          </div>
          <button
            onClick={handleLoad}
            disabled={list.isPending || !baseUrl.trim() || !token.trim()}
            className="rounded-md border border-indigo-300 bg-indigo-50 px-4 py-1.5 text-[13px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            {list.isPending ? "불러오는 중..." : "파견 에이전트 불러오기"}
          </button>
        </div>

        {agents.length > 0 && (
          <div className="mt-4 flex-1 overflow-y-auto rounded-lg border border-slate-200">
            <ul className="divide-y divide-slate-100">
              {agents.map((a) => {
                const id = remoteId(a);
                return (
                  <li key={id} className="flex items-start gap-2 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={!!selected[id]}
                      onChange={(e) => setSelected((s) => ({ ...s, [id]: e.target.checked }))}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-medium text-slate-800">{remoteName(a)}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {id}{a.role ? ` · ${a.role}` : ""}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={handleClose}
            className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50"
          >
            취소
          </button>
          <button
            onClick={handleImport}
            disabled={importMut.isPending || agents.length === 0}
            className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {importMut.isPending ? "등록 중..." : "선택 등록"}
          </button>
        </div>
      </div>
    </div>
  );
}

function errMsg(err: unknown): string | undefined {
  return (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
}
