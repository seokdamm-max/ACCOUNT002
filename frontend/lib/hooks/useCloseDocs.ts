import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type CloseAttachment = {
  id: number;
  orig_name: string;
  mime: string | null;
  size: number;
  created_at: string;
};

export type CloseStatus = "PENDING" | "RECEIVED" | "NA";

export type CloseChecklistItem = {
  id: number;
  company_id: number;
  year: number;
  month: number;
  doc_type: string;
  title: string;
  status: CloseStatus;
  memo: string | null;
  is_default: boolean;
  sort_order: number;
  attachments: CloseAttachment[];
};

export type ReadinessStatus = "READY" | "WARN" | "EMPTY" | "INFO";
export type ReadinessItem = {
  doc_type: string;
  status: ReadinessStatus;
  count: number;
  detail: string;
};

export function useCloseReadiness(companyId: number | null, year: number, month: number) {
  return useQuery({
    queryKey: ["close-readiness", companyId, year, month],
    enabled: companyId != null,
    queryFn: async (): Promise<ReadinessItem[]> => {
      try {
        const { data } = await api.get<{ items: ReadinessItem[] }>("/close-docs/readiness", {
          params: { company_id: companyId, year, month },
        });
        return data.items;
      } catch {
        return [];
      }
    },
  });
}

export function useCloseDocs(companyId: number | null, year: number, month: number) {
  return useQuery({
    queryKey: ["close-docs", companyId, year, month],
    enabled: companyId != null,
    queryFn: async (): Promise<CloseChecklistItem[]> => {
      try {
        const { data } = await api.get<CloseChecklistItem[]>("/close-docs", {
          params: { company_id: companyId, year, month },
        });
        return data;
      } catch {
        return [];
      }
    },
  });
}

const invalidate = (qc: ReturnType<typeof useQueryClient>) =>
  qc.invalidateQueries({ queryKey: ["close-docs"] });

export function useCreateCloseItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      company_id: number;
      year: number;
      month: number;
      title: string;
      doc_type?: string;
    }): Promise<CloseChecklistItem> => {
      const { data } = await api.post<CloseChecklistItem>("/close-docs", payload);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useUpdateCloseItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      id: number;
      patch: { title?: string; status?: CloseStatus; memo?: string | null };
    }): Promise<CloseChecklistItem> => {
      const { data } = await api.put<CloseChecklistItem>(`/close-docs/${vars.id}`, vars.patch);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteCloseItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await api.delete(`/close-docs/${id}`);
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useUploadCloseFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { itemId: number; file: File }): Promise<CloseAttachment> => {
      const fd = new FormData();
      fd.append("file", vars.file);
      const { data } = await api.post<CloseAttachment>(`/close-docs/${vars.itemId}/files`, fd);
      return data;
    },
    onSuccess: () => invalidate(qc),
  });
}

export function useDeleteCloseFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (attId: number): Promise<void> => {
      await api.delete(`/close-docs/files/${attId}`);
    },
    onSuccess: () => invalidate(qc),
  });
}

/** 첨부 파일 다운로드(인증 헤더 유지 위해 blob 으로 받아 objectURL 다운로드). */
export async function downloadCloseFile(att: CloseAttachment) {
  const res = await api.get(`/close-docs/files/${att.id}`, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = att.orig_name;
  a.click();
  URL.revokeObjectURL(url);
}
