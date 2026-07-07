"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMe, useChangePassword } from "@/lib/hooks/useAuth";

export default function PasswordPage() {
  const router = useRouter();
  const { data: me } = useMe();
  const change = useChangePassword();

  const forced = !!me?.must_change_password;

  const [currentPw, setCurrentPw] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [error, setError] = useState("");
  const [doneMsg, setDoneMsg] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setDoneMsg("");
    if (newPw.length < 8) return setError("새 비밀번호는 8자 이상이어야 합니다.");
    if (newPw !== confirmPw) return setError("새 비밀번호가 일치하지 않습니다.");
    try {
      await change.mutateAsync({
        current_password: currentPw,
        new_password: newPw,
        new_email: newEmail.trim() || undefined,
      });
      setDoneMsg("변경되었습니다.");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
      setNewEmail("");
      // 강제 변경이었다면 완료 후 대시보드로
      if (forced) router.replace("/dashboard");
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? "변경 중 오류가 발생했습니다.");
    }
  }

  return (
    <div className="max-w-md space-y-5">
      {forced && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
          <b>보안을 위해 기본 비밀번호를 변경해야 합니다.</b>
          <br />
          새 비밀번호를 설정해야 시스템을 사용할 수 있습니다.
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="mb-1 text-base font-semibold text-slate-800">
          {forced ? "초기 비밀번호 설정" : "비밀번호 변경"}
        </h2>
        <p className="mb-4 text-[12px] text-slate-500">
          현재 계정: <span className="font-medium text-slate-700">{me?.email ?? "-"}</span>
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-slate-700">현재 비밀번호 *</label>
            <input
              type="password"
              required
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder={forced ? "기본 비밀번호 입력" : "현재 비밀번호"}
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-700">
              아이디(이메일) 변경 <span className="text-slate-400">(선택)</span>
            </label>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder={me?.email ?? "새 이메일(아이디)"}
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-700">새 비밀번호 *</label>
            <input
              type="password"
              required
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder="8자 이상"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-700">새 비밀번호 확인 *</label>
            <input
              type="password"
              required
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              placeholder="새 비밀번호 재입력"
            />
          </div>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p>}
          {doneMsg && <p className="rounded-lg bg-green-50 px-3 py-2 text-[12px] text-green-700">{doneMsg}</p>}

          <button
            type="submit"
            disabled={change.isPending}
            className="w-full rounded-md bg-indigo-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {change.isPending ? "변경 중..." : forced ? "비밀번호 설정하고 시작하기" : "변경"}
          </button>
        </form>
      </div>
    </div>
  );
}
