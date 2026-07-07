import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type BizPartner = {
  id: number;
  company_id: number | null;
  biz_no: string | null;
  name: string;
  ceo_name: string | null;
  biz_item: string | null;
  email: string | null;
  phone: string | null;
  memo: string | null;
  is_active: boolean;
  created_at: string;
};

export type BizPartnerInput = {
  company_id?: number | null;
  biz_no?: string | null;
  name: string;
  ceo_name?: string | null;
  biz_item?: string | null;
  email?: string | null;
  phone?: string | null;
  memo?: string | null;
};

export function useBizPartners(companyId?: number | null, q?: string) {
  return useQuery({
    queryKey: ["biz-partners", companyId ?? null, q ?? ""],
    queryFn: async (): Promise<BizPartner[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId != null) params.company_id = companyId;
        if (q) params.q = q;
        const { data } = await api.get<BizPartner[]>("/biz-partners", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateBizPartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: BizPartnerInput): Promise<BizPartner> => {
      const { data } = await api.post<BizPartner>("/biz-partners", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["biz-partners"] }),
  });
}

export function useUpdateBizPartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: Partial<BizPartnerInput> & { is_active?: boolean } }): Promise<BizPartner> => {
      const { data } = await api.put<BizPartner>(`/biz-partners/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["biz-partners"] }),
  });
}

export function useDeleteBizPartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/biz-partners/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["biz-partners"] }),
  });
}
