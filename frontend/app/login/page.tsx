"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import axios from "axios";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api/v1";

type Template = "A" | "B" | "C";

const TEMPLATE_LABELS: Record<Template, string> = {
  A: "스플릿",
  B: "미니멀",
  C: "다크",
};

/* ── 공통 로직 훅 ─────────────────────────────────────── */
function useLoginLogic() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = searchParams.get("token");
    if (token) {
      localStorage.setItem("access_token", token);
      localStorage.setItem("token_issued_at", String(Date.now()));
      router.replace("/dashboard");
    }
    // Google 가입이 승인 대기인 경우 콜백이 ?pending=1 로 돌려보낸다
    if (searchParams.get("pending")) {
      setNotice("관리자 승인 대기 중인 계정입니다. 승인 후 로그인할 수 있습니다.");
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (localStorage.getItem("access_token")) {
      router.replace("/dashboard");
    }
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const form = new URLSearchParams();
      form.append("username", email);
      form.append("password", password);
      const { data } = await axios.post(`${API_BASE}/auth/login`, form, {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("token_issued_at", String(Date.now()));
      router.replace("/dashboard");
    } catch (err: unknown) {
      // 승인 대기/거절(403) 등 서버 메시지를 그대로 노출
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(detail ?? "이메일 또는 비밀번호가 올바르지 않습니다.");
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleLogin() {
    window.location.href = `${API_BASE}/auth/google`;
  }

  return { email, setEmail, password, setPassword, error, notice, loading, handleSubmit, handleGoogleLogin };
}

/* ── Google 아이콘 ─────────────────────────────────────── */
function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

/* ══════════════════════════════════════════════════════════
   Template A — 좌우 스플릿 (전문적인 엔터프라이즈 스타일)
══════════════════════════════════════════════════════════ */
function TemplateA() {
  const { email, setEmail, password, setPassword, error, notice, loading, handleSubmit, handleGoogleLogin } = useLoginLogic();

  return (
    <div className="flex min-h-screen">
      {/* 좌측 브랜드 패널 */}
      <div className="hidden w-[45%] flex-col justify-between bg-indigo-950 p-12 lg:flex">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500">
              <span className="text-base font-bold text-white">A</span>
            </div>
            <span className="text-lg font-semibold text-white">AccAgent</span>
          </div>
          <p className="mt-2 text-sm text-indigo-300">법인 회계 자동화 플랫폼</p>
        </div>

        <div className="space-y-6">
          <h2 className="text-3xl font-bold leading-snug text-white">
            회계 업무를<br />
            AI가 자동으로<br />
            처리합니다.
          </h2>
          <ul className="space-y-3">
            {[
              "급여·4대보험 자동 계산",
              "세금계산서 발행 관리",
              "통장·카드 AI 자동 분류",
              "세무 일정 알림 및 신고",
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-sm text-indigo-200">
                <svg className="h-4 w-4 shrink-0 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-indigo-500">© 2026 AccAgent. All rights reserved.</p>
      </div>

      {/* 우측 폼 패널 */}
      <div className="flex flex-1 flex-col items-center justify-center bg-white px-8">
        <div className="w-full max-w-sm">
          {/* 모바일용 로고 */}
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600">
                <span className="text-sm font-bold text-white">A</span>
              </div>
              <span className="font-semibold text-slate-800">AccAgent</span>
            </div>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-slate-900">로그인</h1>
            <p className="mt-1 text-sm text-slate-500">계속하려면 계정에 로그인하세요.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">이메일</label>
              <input
                type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                placeholder="admin@accagent.com"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">비밀번호</label>
              </div>
              <input
                type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                placeholder="••••••••"
              />
            </div>

            {notice && (
              <div className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-700">{notice}</div>
            )}
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-600">
                <svg className="h-4 w-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z" clipRule="evenodd"/>
                </svg>
                {error}
              </div>
            )}

            <button
              type="submit" disabled={loading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50"
            >
              {loading ? "로그인 중..." : "로그인"}
            </button>
          </form>

          <div className="mt-5 flex items-center gap-3">
            <hr className="flex-1 border-slate-200" />
            <span className="text-xs text-slate-400">또는</span>
            <hr className="flex-1 border-slate-200" />
          </div>

          <button
            onClick={handleGoogleLogin}
            className="mt-4 flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <GoogleIcon />
            Google로 로그인
          </button>

          <p className="mt-6 text-center text-sm text-slate-500">
            아직 계정이 없으신가요?{" "}
            <a href="/signup" className="font-semibold text-indigo-600 hover:underline">
              회원가입
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   Template B — 미니멀 센터 카드 (깔끔한 모던 스타일)
══════════════════════════════════════════════════════════ */
function TemplateB() {
  const { email, setEmail, password, setPassword, error, notice, loading, handleSubmit, handleGoogleLogin } = useLoginLogic();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-[400px]">
        {/* 로고 영역 */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-200">
            <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 11h.01M12 11h.01M15 11h.01M4 19h16a1 1 0 001-1V6a1 1 0 00-1-1H4a1 1 0 00-1 1v12a1 1 0 001 1z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">AccAgent</h1>
          <p className="mt-1 text-sm text-slate-500">법인 회계 자동화 플랫폼</p>
        </div>

        {/* 카드 */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <button
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors"
          >
            <GoogleIcon />
            Google 계정으로 계속하기
          </button>

          <div className="my-5 flex items-center gap-3">
            <hr className="flex-1 border-slate-100" />
            <span className="text-xs font-medium text-slate-400">이메일로 로그인</span>
            <hr className="flex-1 border-slate-100" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <input
                type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
                placeholder="이메일 주소"
              />
            </div>
            <div>
              <input
                type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="block w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm placeholder-slate-400 transition-colors focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/20"
                placeholder="비밀번호"
              />
            </div>

            {notice && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">{notice}</p>
            )}
            {error && (
              <p className="text-xs text-red-500">{error}</p>
            )}

            <button
              type="submit" disabled={loading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? "로그인 중..." : "로그인"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            아직 계정이 없으신가요?{" "}
            <a href="/signup" className="font-semibold text-indigo-600 hover:underline">
              회원가입
            </a>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          © 2026 AccAgent · 법인 회계 자동화
        </p>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   Template C — 다크 글래스모피즘 (프리미엄 다크 스타일)
══════════════════════════════════════════════════════════ */
function TemplateC() {
  const { email, setEmail, password, setPassword, error, notice, loading, handleSubmit, handleGoogleLogin } = useLoginLogic();

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4">
      {/* 배경 그라디언트 오브 */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/4 top-1/4 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="absolute right-1/4 bottom-1/4 h-80 w-80 translate-x-1/2 translate-y-1/2 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-500/10 blur-2xl" />
      </div>

      {/* 글래스 카드 */}
      <div className="relative w-full max-w-sm">
        {/* 로고 */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/10 shadow-xl backdrop-blur-sm">
            <span className="text-2xl font-bold text-white">A</span>
          </div>
          <h1 className="text-2xl font-bold text-white">AccAgent</h1>
          <p className="mt-1 text-sm text-slate-400">법인 회계 자동화 플랫폼</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium uppercase tracking-widest text-slate-400">이메일</label>
              <input
                type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-2 block w-full rounded-lg border border-white/10 bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-400/60 focus:outline-none focus:ring-1 focus:ring-indigo-400/40"
                placeholder="admin@accagent.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium uppercase tracking-widest text-slate-400">비밀번호</label>
              <input
                type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-2 block w-full rounded-lg border border-white/10 bg-white/8 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 transition-colors focus:border-indigo-400/60 focus:outline-none focus:ring-1 focus:ring-indigo-400/40"
                placeholder="••••••••"
              />
            </div>

            {notice && (
              <div className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3.5 py-2.5 text-sm text-amber-300">
                {notice}
              </div>
            )}
            {error && (
              <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit" disabled={loading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition-all hover:bg-indigo-500 hover:shadow-indigo-500/40 disabled:opacity-50"
            >
              {loading ? "로그인 중..." : "로그인"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <hr className="flex-1 border-white/10" />
            <span className="text-xs text-slate-500">또는</span>
            <hr className="flex-1 border-white/10" />
          </div>

          <button
            onClick={handleGoogleLogin}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-white/10 bg-white/8 px-4 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
          >
            <GoogleIcon />
            Google로 로그인
          </button>

          <p className="mt-6 text-center text-sm text-slate-400">
            아직 계정이 없으신가요?{" "}
            <a href="/signup" className="font-semibold text-indigo-300 hover:text-white hover:underline">
              회원가입
            </a>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-slate-600">© 2026 AccAgent</p>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   메인 — 템플릿 선택기
══════════════════════════════════════════════════════════ */
function LoginWithSelector() {
  const [template, setTemplate] = useState<Template>("A");

  return (
    <div className="relative">
      {/* 우측 상단 고정 템플릿 선택기 */}
      <div className="fixed right-4 top-4 z-50 flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur">
        <span className="px-2 text-[10px] font-medium text-slate-400">디자인</span>
        {(["A", "B", "C"] as Template[]).map((t) => (
          <button
            key={t}
            onClick={() => setTemplate(t)}
            className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-all ${
              template === t
                ? "bg-indigo-600 text-white shadow-sm"
                : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            {TEMPLATE_LABELS[t]}
          </button>
        ))}
      </div>

      {template === "A" && <TemplateA />}
      {template === "B" && <TemplateB />}
      {template === "C" && <TemplateC />}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginWithSelector />
    </Suspense>
  );
}
