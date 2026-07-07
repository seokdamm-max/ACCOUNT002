import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type CardType = "CREDIT" | "DEBIT";
export type CardMatchStatus = "UNMATCHED" | "MATCHED" | "PENDING";

export type CardUsage = {
  id: number;
  company_id: number;
  card_type: CardType;
  usage_date: string;
  card_issuer: string | null;
  card_last4: string | null;
  merchant: string | null;
  amount: string; // Decimal as string
  approval_no: string | null;
  category: string | null;
  memo: string | null;
  match_status: CardMatchStatus;
  matched_fund_txn_id: number | null;
  created_at: string;
};

export type CardUsageCreate = {
  company_id: number;
  card_type: CardType;
  usage_date: string;
  card_issuer?: string | null;
  card_last4?: string | null;
  merchant?: string | null;
  amount: number;
  approval_no?: string | null;
  category?: string | null;
  memo?: string | null;
};

export type MatchResult = { matched: number; pending: number; cards_scanned: number };
export type ImportResult = { created: number; skipped: number; duplicates: number };

export type UnmatchedCard = {
  id: number;
  usage_date: string;
  card_type: CardType;
  merchant: string | null;
  amount: number;
  match_status: CardMatchStatus;
  card_issuer: string | null;
};
export type ReviewFund = {
  id: number;
  txn_date: string;
  counterparty: string | null;
  amount: number;
  description: string | null;
};
export type UnmatchedQueues = {
  unmatched_cards: UnmatchedCard[];
  review_fund: ReviewFund[];
};

export type VerifyReport = {
  year: number;
  month: number;
  card_debit_total: number;
  card_credit_total: number;
  matched_count: number;
  matched_card_total: number;
  matched_fund_total: number;
  reconciled: boolean;
  unmatched_debit_count: number;
  unmatched_debit_total: number;
  pending_credit_count: number;
  review_fund_count: number;
  review_fund_total: number;
};

export function useCardUsage(
  companyId?: number | null,
  opts?: { year?: number; month?: number; matchStatus?: CardMatchStatus }
) {
  const { year, month, matchStatus } = opts ?? {};
  return useQuery({
    queryKey: ["card-usage", companyId ?? null, year ?? "", month ?? "", matchStatus ?? ""],
    enabled: companyId != null,
    queryFn: async (): Promise<CardUsage[]> => {
      const params: Record<string, unknown> = { company_id: companyId };
      if (year) params.year = year;
      if (month) params.month = month;
      if (matchStatus) params.match_status = matchStatus;
      const { data } = await api.get<CardUsage[]>("/card-usage", { params });
      return data;
    },
  });
}

export function useCardUnmatched(companyId?: number | null, year?: number, month?: number) {
  return useQuery({
    queryKey: ["card-usage-unmatched", companyId ?? null, year ?? "", month ?? ""],
    enabled: companyId != null && !!year && !!month,
    queryFn: async (): Promise<UnmatchedQueues> => {
      const { data } = await api.get<UnmatchedQueues>("/card-usage/unmatched", {
        params: { company_id: companyId, year, month },
      });
      return data;
    },
  });
}

export function useCardVerify(companyId?: number | null, year?: number, month?: number) {
  return useQuery({
    queryKey: ["card-usage-verify", companyId ?? null, year ?? "", month ?? ""],
    enabled: companyId != null && !!year && !!month,
    queryFn: async (): Promise<VerifyReport> => {
      const { data } = await api.get<VerifyReport>("/card-usage/verify", {
        params: { company_id: companyId, year, month },
      });
      return data;
    },
  });
}

function invalidateCard(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["card-usage"] });
  qc.invalidateQueries({ queryKey: ["card-usage-unmatched"] });
  qc.invalidateQueries({ queryKey: ["card-usage-verify"] });
  qc.invalidateQueries({ queryKey: ["fund"] });
}

export function useImportCardUsage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { companyId: number; file: File; defaultType?: CardType }) => {
      const fd = new FormData();
      fd.append("company_id", String(vars.companyId));
      fd.append("default_type", vars.defaultType ?? "DEBIT");
      fd.append("file", vars.file);
      const { data } = await api.post<ImportResult>("/card-usage/import", fd);
      return data;
    },
    onSuccess: () => invalidateCard(qc),
  });
}

export function useCreateCardUsage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CardUsageCreate) => {
      const { data } = await api.post<CardUsage>("/card-usage", payload);
      return data;
    },
    onSuccess: () => invalidateCard(qc),
  });
}

export function useUpdateCardUsage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<CardUsageCreate> }) => {
      const { data } = await api.put<CardUsage>(`/card-usage/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => invalidateCard(qc),
  });
}

export function useDeleteCardUsage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/card-usage/${id}`);
    },
    onSuccess: () => invalidateCard(qc),
  });
}

export function useMatchCards() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { companyId: number; year: number; month: number }) => {
      const { data } = await api.post<MatchResult>("/card-usage/match", null, {
        params: { company_id: vars.companyId, year: vars.year, month: vars.month },
      });
      return data;
    },
    onSuccess: () => invalidateCard(qc),
  });
}

export function useUnmatchCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { data } = await api.post<{ ok: boolean }>(`/card-usage/unmatch/${id}`);
      return data;
    },
    onSuccess: () => invalidateCard(qc),
  });
}
