import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type FundCategory = {
  id: number;
  company_id: number | null;
  group_name: string | null;
  name: string;
  sort_order: number;
  is_active: boolean;
};

const UNGROUPED = "(미분류)";

/** 항목을 대분류(group_name)별로 묶어 optgroup 렌더에 쓸 배열을 만든다. */
export function groupCategories(cats: FundCategory[]): { group: string; items: FundCategory[] }[] {
  const order: string[] = [];
  const map = new Map<string, FundCategory[]>();
  for (const c of cats) {
    const g = c.group_name?.trim() || UNGROUPED;
    if (!map.has(g)) {
      map.set(g, []);
      order.push(g);
    }
    map.get(g)!.push(c);
  }
  // (미분류)는 항상 마지막으로
  order.sort((a, b) => (a === UNGROUPED ? 1 : b === UNGROUPED ? -1 : 0));
  return order.map((group) => ({ group, items: map.get(group)! }));
}

export function useFundCategories(companyId?: number | null) {
  return useQuery({
    queryKey: ["fund-categories", companyId ?? null],
    queryFn: async (): Promise<FundCategory[]> => {
      try {
        const params: Record<string, unknown> = {};
        if (companyId != null) params.company_id = companyId;
        const { data } = await api.get<FundCategory[]>("/fund/categories", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateFundCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { company_id?: number | null; group_name?: string | null; name: string; sort_order?: number }): Promise<FundCategory> => {
      const { data } = await api.post<FundCategory>("/fund/categories", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund-categories"] }),
  });
}

export function useUpdateFundCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: number; patch: { group_name?: string | null; name?: string; sort_order?: number; is_active?: boolean } }): Promise<FundCategory> => {
      const { data } = await api.put<FundCategory>(`/fund/categories/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund-categories"] }),
  });
}

export function useDeleteFundCategory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/fund/categories/${id}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["fund-categories"] }),
  });
}
