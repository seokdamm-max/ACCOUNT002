import axios from "axios";

const baseURL =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000/api/v1";

export const api = axios.create({ baseURL });

const TOKEN_KEY = "access_token";
const ISSUED_KEY = "token_issued_at";
// 토큰 발급 후 이 시간이 지난 상태에서 사용자가 활동(API 호출)하면 백그라운드로 자동 연장
const REFRESH_AFTER_MS = 30 * 60 * 1000; // 30분

let refreshing = false;

function storeToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(ISSUED_KEY, String(Date.now()));
}

// 활동 중 세션 자동 연장: 토큰이 오래되었으면 새 토큰으로 교체
async function maybeRefresh() {
  if (refreshing || typeof window === "undefined") return;
  const token = window.localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  const issued = Number(window.localStorage.getItem(ISSUED_KEY) ?? 0);
  if (issued && Date.now() - issued < REFRESH_AFTER_MS) return;
  refreshing = true;
  try {
    // api 인스턴스가 아니라 raw axios — 응답 인터셉터 재귀 방지
    const res = await axios.post(`${baseURL}/auth/refresh`, null, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const next = res.data?.access_token;
    if (next) storeToken(next);
  } catch {
    /* 갱신 실패는 무시 — 만료되면 다음 401에서 로그아웃 처리 */
  } finally {
    refreshing = false;
  }
}

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      // 기존 로그인 세션 호환: 발급시각이 없으면 현재시각으로 보정
      if (!window.localStorage.getItem(ISSUED_KEY)) {
        window.localStorage.setItem(ISSUED_KEY, String(Date.now()));
      }
    }
  }
  return config;
});

api.interceptors.response.use(
  (r) => {
    // 사용자가 활동(API 호출) 중이고 토큰이 오래되었으면 백그라운드 연장
    void maybeRefresh();
    return r;
  },
  (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(ISSUED_KEY);
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);
