import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCompanyStore } from "@/lib/store/companyStore";

export type Company = {
  id: number;
  code: string;
  name: string;
  biz_type: string; // 조직형태: CORP_STOCK..INDIVIDUAL (constants/bizTypes)
  industry_type: string;
  vat_type: string; // 과세유형: GENERAL | SIMPLIFIED | EXEMPT
  biz_reg_no: string;
  corp_reg_no: string | null;
  fiscal_year_end: number;
  representative_name: string | null;
  address: string | null;
  is_active: boolean;
  created_by: number | null;
};

export type CompanyCreate = {
  code?: string; // 미지정 시 서버가 자동 할당
  name: string;
  biz_type: string; // 조직형태: CORP_STOCK..INDIVIDUAL (constants/bizTypes)
  industry_type: string;
  vat_type: string; // 과세유형: GENERAL | SIMPLIFIED | EXEMPT
  biz_reg_no: string;
  corp_reg_no?: string;
  fiscal_year_end?: number;
  representative_name?: string;
  address?: string;
};

// isActive: true=활성만(기본), false=비활성만, undefined=전체
export function useCompanies(isActive: boolean | undefined = true) {
  return useQuery({
    queryKey: ["companies", isActive],
    queryFn: async (): Promise<Company[]> => {
      try {
        const params = isActive === undefined ? {} : { is_active: isActive };
        const { data } = await api.get<Company[]>("/companies", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CompanyCreate): Promise<Company> => {
      const { data } = await api.post<Company>("/companies", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
  });
}

export type CompanyUpdate = Partial<Omit<CompanyCreate, "code">> & { is_active?: boolean };

export function useUpdateCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: CompanyUpdate }): Promise<Company> => {
      const { data } = await api.put<Company>(`/companies/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
  });
}

export function useDeleteCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/companies/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
  });
}

export function useCurrentCompany() {
  const selectedId = useCompanyStore((s) => s.selectedId);
  const { data: companies = [] } = useCompanies();
  const company = selectedId !== null ? companies.find((c) => c.id === selectedId) ?? null : null;
  return {
    selectedDbId: selectedId,
    company,
    companyName: company?.name ?? "업체 선택",
  };
}
