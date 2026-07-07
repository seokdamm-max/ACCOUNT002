export type AuthMethod = "API_KEY" | "OAUTH" | "NONE";

export type ProviderDef = {
  id: string;
  name: string;
  shortName: string;
  agentType: "CLAUDE_API" | "BRAIN_OS" | "CUSTOM";
  supportedAuth: AuthMethod[];
  defaultAuth: AuthMethod;
  defaultBaseUrl?: string;
  requiresModel: boolean;
  defaultModel?: string;
  oauthAutoConnect: boolean; // 백엔드 OAuth dance 자동 지원 여부
  oauthNote?: string;        // OAuth 토큰 입력 시 안내 문구
  icon: string;              // 이모지 또는 텍스트 아이콘
  color: string;             // Tailwind bg 색상 (카드 배경)
};

export const AI_PROVIDERS: ProviderDef[] = [
  {
    id: "anthropic",
    name: "Anthropic (Claude)",
    shortName: "Anthropic",
    agentType: "CLAUDE_API",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://api.anthropic.com",
    requiresModel: true,
    defaultModel: "claude-opus-4-8",
    oauthAutoConnect: false,
    icon: "🤖",
    color: "bg-orange-50 border-orange-200",
  },
  {
    id: "openai",
    name: "OpenAI",
    shortName: "OpenAI",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresModel: true,
    defaultModel: "gpt-4o",
    oauthAutoConnect: false,
    icon: "⚡",
    color: "bg-green-50 border-green-200",
  },
  {
    id: "google",
    name: "Google (Gemini / Vertex AI)",
    shortName: "Google",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY", "OAUTH"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://generativelanguage.googleapis.com",
    requiresModel: true,
    defaultModel: "gemini-1.5-pro",
    oauthAutoConnect: true, // 백엔드 Google OAuth dance 지원
    oauthNote: "Google Cloud 계정으로 자동 연결합니다. Vertex AI 접근 권한이 필요합니다.",
    icon: "🌐",
    color: "bg-blue-50 border-blue-200",
  },
  {
    id: "azure",
    name: "Azure OpenAI",
    shortName: "Azure",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY", "OAUTH"],
    defaultAuth: "API_KEY",
    requiresModel: true,
    defaultModel: "gpt-4o",
    oauthAutoConnect: false,
    oauthNote:
      "Azure 포털에서 OAuth2.0 액세스 토큰을 발급받아 입력하세요. (Azure AD → 앱 등록 → 토큰 발급)",
    icon: "☁️",
    color: "bg-sky-50 border-sky-200",
  },
  {
    id: "brainos",
    name: "Brain OS",
    shortName: "Brain OS",
    agentType: "BRAIN_OS",
    supportedAuth: ["API_KEY", "OAUTH"],
    defaultAuth: "API_KEY",
    requiresModel: false,
    oauthAutoConnect: false,
    oauthNote: "Brain OS 포털에서 OAuth2.0 액세스 토큰을 발급받아 입력하세요.",
    icon: "🧠",
    color: "bg-violet-50 border-violet-200",
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    shortName: "HuggingFace",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://api-inference.huggingface.co",
    requiresModel: true,
    defaultModel: "meta-llama/Llama-3-8b-instruct",
    oauthAutoConnect: false,
    icon: "🤗",
    color: "bg-yellow-50 border-yellow-200",
  },
  {
    id: "ollama",
    name: "Ollama (로컬)",
    shortName: "Ollama",
    agentType: "CUSTOM",
    supportedAuth: ["NONE"],
    defaultAuth: "NONE",
    defaultBaseUrl: "http://localhost:11434",
    requiresModel: true,
    defaultModel: "llama3",
    oauthAutoConnect: false,
    icon: "🦙",
    color: "bg-gray-50 border-gray-200",
  },
  {
    id: "zai",
    name: "Z.AI (GLM)",
    shortName: "Z.AI",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://api.z.ai/api/paas/v4",
    requiresModel: true,
    defaultModel: "glm-4.6",
    oauthAutoConnect: false,
    icon: "💠",
    color: "bg-indigo-50 border-indigo-200",
  },
  {
    id: "groq",
    name: "Groq",
    shortName: "Groq",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresModel: true,
    defaultModel: "llama-3.3-70b-versatile",
    oauthAutoConnect: false,
    icon: "🚀",
    color: "bg-rose-50 border-rose-200",
  },
  {
    id: "custom",
    name: "커스텀 (OpenAI 호환)",
    shortName: "커스텀",
    agentType: "CUSTOM",
    supportedAuth: ["API_KEY"],
    defaultAuth: "API_KEY",
    requiresModel: true,
    oauthAutoConnect: false,
    icon: "⚙️",
    color: "bg-slate-50 border-slate-200",
  },
];

export const AUTH_LABELS: Record<AuthMethod, string> = {
  API_KEY: "API 키",
  OAUTH: "OAuth 2.0",
  NONE: "인증 없음",
};

export const AUTH_COLORS: Record<AuthMethod, string> = {
  API_KEY: "bg-blue-100 text-blue-700",
  OAUTH: "bg-green-100 text-green-700",
  NONE: "bg-gray-100 text-gray-600",
};

export function getProvider(id: string): ProviderDef | undefined {
  return AI_PROVIDERS.find((p) => p.id === id);
}
