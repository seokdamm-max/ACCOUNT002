import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Currency = string; // 등록된 통화 코드 (KRW/USD/USDT/BTC...)
export type Direction = "IN" | "OUT";

export type FundTxn = {
  id: number;
  company_id: number;
  txn_date: string; // 입출금일
  txn_time: string | null;
  accrual_date: string | null; // 귀속일
  currency: Currency;
  direction: Direction;
  amount: string; // Decimal as string
  category: string | null;
  category_edited: boolean;
  counterparty: string | null;
  description: string | null;
  tags: string[];
  is_card_candidate: boolean;
  matched_card_id: number | null;
  account_id: number | null;
  created_at: string;
};

export type CurrencyBalance = {
  currency: string;
  in_total: string;
  out_total: string;
  balance: string;
};

export type FundCreate = {
  company_id: number;
  txn_date: string;
  accrual_date?: string | null;
  currency: Currency;
  direction: Direction;
  amount: number;
  category?: string | null;
  counterparty?: string;
  description?: string;
};

export type FundQueryOpts = {
  currency?: Currency;
  start?: string; // 귀속일 시작
  end?: string; // 귀속일 끝
  txnStart?: string; // 입출금일 시작
  txnEnd?: string; // 입출금일 끝
};

export type FundPage = { items: FundTxn[]; total: number };

function fundParams(companyId: number, opts?: FundQueryOpts): Record<string, unknown> {
  const { currency, start, end, txnStart, txnEnd } = opts ?? {};
  const params: Record<string, unknown> = { company_id: companyId };
  if (currency) params.currency = currency;
  if (start) params.start_date = start;
  if (end) params.end_date = end;
  if (txnStart) params.txn_start_date = txnStart;
  if (txnEnd) params.txn_end_date = txnEnd;
  return params;
}

/** 서버 페이지네이션 목록 조회. page/pageSize 지정 시 해당 페이지만 받고 전체 건수는 헤더에서. */
export function useFundTransactions(
  companyId?: number | null,
  opts?: FundQueryOpts & { page?: number; pageSize?: number }
) {
  const { currency, start, end, txnStart, txnEnd, page, pageSize } = opts ?? {};
  return useQuery({
    queryKey: ["fund", companyId ?? null, currency ?? "ALL", start ?? "", end ?? "", txnStart ?? "", txnEnd ?? "", page ?? 0, pageSize ?? 0],
    enabled: companyId != null,
    placeholderData: (prev) => prev, // 페이지 이동 중 이전 데이터 유지(깜빡임 방지)
    queryFn: async (): Promise<FundPage> => {
      try {
        const params = fundParams(companyId as number, { currency, start, end, txnStart, txnEnd });
        if (pageSize) {
          params.limit = pageSize;
          params.offset = ((page ?? 1) - 1) * pageSize;
        }
        const res = await api.get<FundTxn[]>("/fund", { params });
        const total = Number(res.headers["x-total-count"] ?? res.data.length);
        return { items: res.data, total };
      } catch {
        return { items: [], total: 0 };
      }
    },
  });
}

/** 내보내기·인쇄용 — 필터에 맞는 전체 행을 한 번에 조회(페이지 제한 없음). */
export async function fetchAllFund(companyId: number, opts?: FundQueryOpts): Promise<FundTxn[]> {
  const { data } = await api.get<FundTxn[]>("/fund", { params: fundParams(companyId, opts) });
  return data;
}

export type CurrencySummary = {
  opening: number; in_total: number; out_total: number; net: number; closing: number;
};
export type FundPeriodSummary = { start: string; end: string; currencies: Record<string, CurrencySummary> };

/** 조회기간 통화별 요약(전기이월·입금합·출금합·순·기말잔액). 귀속일 기준(기본). */
export function useFundSummary(
  companyId?: number | null,
  opts?: { start?: string; end?: string; currency?: string; basis?: string }
) {
  const { start, end, currency, basis } = opts ?? {};
  return useQuery({
    queryKey: ["fund-summary", companyId ?? null, start ?? "", end ?? "", currency ?? "", basis ?? "accrual"],
    enabled: companyId != null && !!start && !!end,
    queryFn: async (): Promise<FundPeriodSummary> => {
      try {
        const params: Record<string, unknown> = { company_id: companyId, start_date: start, end_date: end, basis: basis ?? "accrual" };
        if (currency) params.currency = currency;
        const { data } = await api.get<FundPeriodSummary>("/fund/summary", { params });
        return data;
      } catch {
        return { start: start ?? "", end: end ?? "", currencies: {} };
      }
    },
  });
}

export function useFundBalance(companyId?: number | null) {
  return useQuery({
    queryKey: ["fund-balance", companyId ?? null],
    enabled: companyId != null,
    queryFn: async (): Promise<CurrencyBalance[]> => {
      try {
        const { data } = await api.get<CurrencyBalance[]>("/fund/balance", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateFund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: FundCreate): Promise<FundTxn> => {
      const { data } = await api.post<FundTxn>("/fund", payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fund"] });
      qc.invalidateQueries({ queryKey: ["fund-balance"] });
    },
  });
}

export function useUpdateFund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      id: number;
      patch: Partial<{
        txn_date: string;
        txn_time: string | null;
        accrual_date: string | null;
        currency: Currency;
        direction: Direction;
        amount: number;
        category: string | null;
        counterparty: string | null;
        description: string | null;
        tags: string[];
      }>;
    }): Promise<FundTxn> => {
      const { data } = await api.put<FundTxn>(`/fund/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fund"] });
      qc.invalidateQueries({ queryKey: ["fund-balance"] });
    },
  });
}

export function useImportFund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { companyId: number; file: File; bankFormatId?: number | null; accountId?: number | null; dedupeMode?: "full" | "loose" }): Promise<{ created: number; skipped: number; duplicates?: number }> => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      if (vars.bankFormatId != null) fd.append("bank_format_id", String(vars.bankFormatId));
      if (vars.accountId != null) fd.append("account_id", String(vars.accountId));
      if (vars.dedupeMode) fd.append("dedupe_mode", vars.dedupeMode);
      fd.append("file", vars.file);
      const { data } = await api.post("/fund/import", fd);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fund"] });
      qc.invalidateQueries({ queryKey: ["fund-balance"] });
      qc.invalidateQueries({ queryKey: ["fund-account-balance"] });
    },
  });
}

export function useAutoCategorize() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (companyId: number): Promise<{ updated: number }> => {
      const { data } = await api.post("/fund/auto-categorize", null, { params: { company_id: companyId } });
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund"] }),
  });
}

export function useDeleteFund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fund/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fund"] });
      qc.invalidateQueries({ queryKey: ["fund-balance"] });
    },
  });
}
