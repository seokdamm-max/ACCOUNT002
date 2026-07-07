// 통화별 금액 입력 유틸 — 한화(소수점 0)는 정수, 그 외는 통화의 소수자리만큼 허용.

import type { FundCurrency } from "@/lib/hooks/useFundCurrencies";

export function currencyDecimals(currencies: FundCurrency[], code: string): number {
  const c = currencies.find((x) => x.code === code);
  if (c) return c.decimals;
  return code === "KRW" ? 0 : 2;
}

/** 입력값을 통화 소수자리에 맞게 정제(숫자/소수점만, 소수자리 제한). */
export function sanitizeAmount(v: string, decimals: number): string {
  if (decimals <= 0) return v.replace(/[^0-9]/g, "");
  const s = v.replace(/[^0-9.]/g, "");
  const parts = s.split(".");
  return parts[0] + (parts.length > 1 ? "." + parts.slice(1).join("").slice(0, decimals) : "");
}

/** 표시용 3자리 콤마(소수부 보존). */
export function formatAmount(s: string, decimals: number): string {
  if (!s) return "";
  const neg = s.startsWith("-");
  const body = neg ? s.slice(1) : s;
  const [int, dec] = body.split(".");
  const intF = (int || "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const out = decimals > 0 && dec !== undefined ? `${intF}.${dec}` : intF;
  return (neg ? "-" : "") + out;
}
