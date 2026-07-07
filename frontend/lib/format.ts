import { format } from "date-fns";

/** 원화 포맷 (DEV_SPEC §13). */
export const formatKRW = (amount: number): string =>
  new Intl.NumberFormat("ko-KR", {
    style: "currency",
    currency: "KRW",
    maximumFractionDigits: 0,
  }).format(amount);

/** 숫자 천단위 콤마. */
export const formatNumber = (amount: number): string =>
  new Intl.NumberFormat("ko-KR").format(amount);

/** 날짜 포맷. */
export const formatDate = (date: string | Date): string =>
  format(new Date(date), "yyyy-MM-dd");
