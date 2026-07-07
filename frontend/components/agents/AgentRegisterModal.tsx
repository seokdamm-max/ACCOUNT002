"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useCreateAgent } from "@/lib/hooks/useAgents";
import {
  AI_PROVIDERS,
  AUTH_LABELS,
  type AuthMethod,
  type ProviderDef,
} from "@/constants/aiProviders";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api/v1";

const schema = z.object({
  name: z.string().min(1, "표시이름을 입력하세요").max(100),
  model_name: z.string().max(100).optional(),
  api_key: z.string().optional(),
  api_endpoint: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

type Step = "provider" | "config";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function AgentRegisterModal({ open, onClose }: Props) {
  const [step, setStep] = useState<Step>("provider");
  const [selectedProvider, setSelectedProvider] = useState<ProviderDef | null>(null);
  const [authMethod, setAuthMethod] = useState<AuthMethod>("API_KEY");
  const [error, setError] = useState("");

  const createAgent = useCreateAgent();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  function handleClose() {
    reset();
    setStep("provider");
    setSelectedProvider(null);
    setAuthMethod("API_KEY");
    setError("");
    onClose();
  }

  function selectProvider(p: ProviderDef) {
    setSelectedProvider(p);
    setAuthMethod(p.defaultAuth);
    setValue("name", `${p.shortName} 연결`);
    setValue("model_name", p.defaultModel ?? "");
    setValue("api_endpoint", p.defaultBaseUrl ?? "");
    setStep("config");
  }

  async function onSubmit(values: FormValues) {
    if (!selectedProvider) return;
    setError("");
    try {
      await createAgent.mutateAsync({
        name: values.name,
        provider: selectedProvider.id,
        agent_type: selectedProvider.agentType,
        auth_type: authMethod,
        api_key: values.api_key || undefined,
        api_endpoint: values.api_endpoint || undefined,
        model_name: values.model_name || undefined,
      });
      handleClose();
    } catch {
      setError("등록에 실패했습니다. 설정을 확인해주세요.");
    }
  }

  function handleGoogleOAuth() {
    const nameEl = document.getElementById("agent-name-field") as HTMLInputElement | null;
    const modelEl = document.getElementById("agent-model-field") as HTMLInputElement | null;
    const name = nameEl?.value || "Google AI 연결";
    const model = modelEl?.value || "";
    window.location.href = `${API_BASE}/agents/oauth/start?provider=google&agent_name=${encodeURIComponent(name)}&model_name=${encodeURIComponent(model)}`;
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl">
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-800">AI 등록</h2>
            {step === "config" && selectedProvider && (
              <p className="text-xs text-slate-500 mt-0.5">{selectedProvider.name}</p>
            )}
          </div>
          <button onClick={handleClose} className="text-slate-400 hover:text-slate-600 text-xl leading-none">✕</button>
        </div>

        {/* 1단계: 공급업체 선택 */}
        {step === "provider" && (
          <div className="p-6">
            <p className="mb-4 text-sm text-slate-500">연결할 AI 서비스를 선택하세요.</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {AI_PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => selectProvider(p)}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 px-3 py-4 text-center transition-all hover:border-indigo-400 hover:shadow-sm ${p.color}`}
                >
                  <span className="text-2xl">{p.icon}</span>
                  <span className="text-xs font-medium text-slate-700 leading-tight">{p.shortName}</span>
                  <div className="flex flex-wrap justify-center gap-1">
                    {p.supportedAuth.map((m) => (
                      <span key={m} className="rounded px-1 py-0.5 text-[10px] font-medium bg-white/70 text-slate-500">
                        {AUTH_LABELS[m]}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 2단계: 연결 설정 */}
        {step === "config" && selectedProvider && (
          <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-5">
            <button
              type="button"
              onClick={() => setStep("provider")}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600"
            >
              ← 공급업체 변경
            </button>

            {/* 표시이름 */}
            <div>
              <label className="block text-sm font-medium text-slate-700">표시이름 *</label>
              <input
                id="agent-name-field"
                {...register("name")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {errors.name && <p className="mt-1 text-xs text-red-500">{errors.name.message}</p>}
            </div>

            {/* 모델명 */}
            {selectedProvider.requiresModel && (
              <div>
                <label className="block text-sm font-medium text-slate-700">모델명</label>
                <input
                  id="agent-model-field"
                  {...register("model_name")}
                  placeholder={selectedProvider.defaultModel}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            )}

            {/* 연결방법 선택 */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">연결방법</label>
              <div className="flex gap-2 flex-wrap">
                {(["API_KEY", "OAUTH", "NONE"] as AuthMethod[]).map((m) => {
                  const supported = selectedProvider.supportedAuth.includes(m);
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!supported}
                      onClick={() => supported && setAuthMethod(m)}
                      title={!supported ? "이 공급업체는 지원하지 않는 방법입니다" : undefined}
                      className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                        authMethod === m
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                          : supported
                          ? "border-slate-300 text-slate-600 hover:border-slate-400"
                          : "border-slate-200 text-slate-300 cursor-not-allowed"
                      }`}
                    >
                      {AUTH_LABELS[m]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* API 키 방법 */}
            {authMethod === "API_KEY" && (
              <div className="space-y-4 rounded-xl bg-slate-50 p-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700">API 키</label>
                  <input
                    {...register("api_key")}
                    type="password"
                    placeholder="sk-..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <p className="mt-1 text-xs text-slate-400">저장 시 AES-256 암호화됩니다.</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Base URL <span className="text-slate-400 font-normal">(선택)</span></label>
                  <input
                    {...register("api_endpoint")}
                    placeholder={selectedProvider.defaultBaseUrl ?? "https://"}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* OAuth 방법 */}
            {authMethod === "OAUTH" && (
              <div className="rounded-xl bg-green-50 border border-green-200 p-4 space-y-4">
                {selectedProvider.oauthAutoConnect ? (
                  <div className="text-center space-y-3">
                    <p className="text-sm text-slate-600">{selectedProvider.oauthNote}</p>
                    <button
                      type="button"
                      onClick={handleGoogleOAuth}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                      </svg>
                      Google로 자동 연결
                    </button>
                    <p className="text-xs text-slate-400">연결 완료 후 자동으로 이 페이지로 돌아옵니다.</p>
                  </div>
                ) : (
                  <div>
                    {selectedProvider.oauthNote && (
                      <div className="mb-3 rounded-lg bg-white border border-green-100 p-3 text-xs text-slate-600">
                        💡 {selectedProvider.oauthNote}
                      </div>
                    )}
                    <label className="block text-sm font-medium text-slate-700">OAuth 액세스 토큰</label>
                    <textarea
                      {...register("api_key")}
                      rows={3}
                      placeholder="발급받은 OAuth 액세스 토큰을 붙여넣으세요"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <p className="mt-1 text-xs text-slate-400">저장 시 AES-256 암호화됩니다.</p>
                  </div>
                )}
              </div>
            )}

            {/* 인증 없음 */}
            {authMethod === "NONE" && (
              <div className="rounded-xl bg-slate-50 p-4 space-y-3">
                <p className="text-xs text-slate-500">
                  로컬 서비스 (Ollama 등)는 인증 없이 Base URL만으로 연결합니다.
                </p>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Base URL</label>
                  <input
                    {...register("api_endpoint")}
                    placeholder={selectedProvider.defaultBaseUrl ?? "http://localhost:11434"}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
            )}

            {/* 등록 버튼 (OAuth 자동연결은 제외) */}
            {!(authMethod === "OAUTH" && selectedProvider.oauthAutoConnect) && (
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isSubmitting ? "등록 중..." : "AI 등록"}
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
