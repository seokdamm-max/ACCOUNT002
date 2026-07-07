import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type FixedAsset = {
  id: number;
  company_id: number;
  name: string;
  asset_account_code: string;
  acquisition_date: string;
  acquisition_cost: string;
  salvage_value: string;
  useful_life_years: number;
  method: string;
  memo: string | null;
  disposed_date: string | null;
  is_active: boolean;
  created_at: string;
};

export type DepreciationRow = {
  asset_id: number;
  name: string;
  asset_account_code: string;
  acquisition_date: string;
  acquisition_cost: string;
  salvage_value: string;
  useful_life_years: number;
  monthly_depreciation: string;
  depreciation_this_year: string;
  accumulated_depreciation: string;
  book_value: string;
  fully_depreciated: boolean;
};

export type DepreciationSummary = {
  company_id: number;
  company_name: string;
  year: number;
  rows: DepreciationRow[];
  total_cost: string;
  total_depreciation_this_year: string;
  total_accumulated: string;
  total_book_value: string;
};

export type FixedAssetCreate = {
  company_id: number;
  name: string;
  asset_account_code: string;
  acquisition_date: string;
  acquisition_cost: number;
  salvage_value?: number;
  useful_life_years: number;
  memo?: string;
};

export function useFixedAssets(companyId: number | null) {
  return useQuery({
    queryKey: ["fixed-assets", companyId],
    enabled: companyId !== null,
    queryFn: async (): Promise<FixedAsset[]> => {
      try {
        const { data } = await api.get<FixedAsset[]>("/fixed-assets", {
          params: { company_id: companyId },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useDepreciation(companyId: number | null, year: number) {
  return useQuery({
    queryKey: ["depreciation", companyId, year],
    enabled: companyId !== null,
    queryFn: async (): Promise<DepreciationSummary | null> => {
      try {
        const { data } = await api.get<DepreciationSummary>("/fixed-assets/depreciation", {
          params: { company_id: companyId, year },
        });
        return data;
      } catch {
        return null;
      }
    },
  });
}

export function useCreateFixedAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: FixedAssetCreate): Promise<FixedAsset> => {
      const { data } = await api.post<FixedAsset>("/fixed-assets", payload);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fixed-assets"] });
      qc.invalidateQueries({ queryKey: ["depreciation"] });
    },
  });
}

export function useDeleteFixedAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fixed-assets/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["fixed-assets"] });
      qc.invalidateQueries({ queryKey: ["depreciation"] });
    },
  });
}
