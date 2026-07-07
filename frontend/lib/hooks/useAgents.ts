import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export type Agent = {
  id: number;
  name: string;
  provider: string | null;
  agent_type: "CLAUDE_API" | "BRAIN_OS" | "CUSTOM";
  auth_type: "API_KEY" | "OAUTH" | "NONE";
  api_endpoint: string | null;
  model_name: string | null;
  capabilities: { tasks?: string[] } | null;
  config: Record<string, unknown> | null;
  is_active: boolean;
  created_at: string;
};

export type AgentActivity = {
  id: number;
  action: string;
  table_name: string;
  new_value: Record<string, unknown> | null;
  created_at: string;
};

export function useAgents(isActive?: boolean) {
  return useQuery({
    queryKey: ["agents", isActive],
    queryFn: async (): Promise<Agent[]> => {
      try {
        const params: Record<string, boolean> = {};
        if (isActive !== undefined) params.is_active = isActive;
        const { data } = await api.get<Agent[]>("/agents", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useCreateAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name: string;
      provider?: string;
      agent_type: string;
      auth_type?: string;
      api_endpoint?: string;
      api_key?: string;
      model_name?: string;
      capabilities?: object;
      config?: object;
    }): Promise<Agent> => {
      const { data } = await api.post<Agent>("/agents", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents"] }),
  });
}

export function useDeleteAgent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (agentId: number): Promise<void> => {
      await api.delete(`/agents/${agentId}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents"] }),
  });
}

export function useAgentActivity(agentId: number | null) {
  return useQuery({
    queryKey: ["agent-activity", agentId],
    enabled: agentId !== null,
    queryFn: async (): Promise<AgentActivity[]> => {
      try {
        const { data } = await api.get<AgentActivity[]>(`/agents/${agentId}/activity`);
        return data;
      } catch {
        return [];
      }
    },
  });
}

export function useDispatch() {
  return useMutation({
    mutationFn: async (payload: {
      agent_id: number;
      company_id: number;
      task_type: string;
      payload?: object;
    }): Promise<Record<string, unknown>> => {
      const { data } = await api.post<Record<string, unknown>>("/agents/dispatch", payload);
      return data;
    },
  });
}

// ---------- Brain OS 파견 연동 ----------

export type BrainosAgent = {
  agent_id?: string;
  id?: string;
  name?: string;
  role?: string;
  description?: string;
  [k: string]: unknown;
};

export type DispatchTask = {
  id: number;
  agent_id: number;
  company_id: number | null;
  session_id: string | null;
  brainos_task_id: string | null;
  message: string;
  response: Record<string, unknown> | null;
  status: string;
  created_at: string;
  updated_at: string;
};

/** 등록 전: Brain OS 에서 파견 가능한 에이전트 목록 미리보기 */
export function useBrainosList() {
  return useMutation({
    mutationFn: async (payload: { base_url: string; token: string }): Promise<BrainosAgent[]> => {
      const { data } = await api.post<BrainosAgent[]>("/agents/brainos/list", payload);
      return data;
    },
  });
}

/** 선택한 Brain OS 에이전트를 로컬에 등록(연동) */
export function useBrainosImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      base_url: string;
      token: string;
      agents: { agent_id: string; name: string; role?: string; meta?: object }[];
    }): Promise<Agent[]> => {
      const { data } = await api.post<Agent[]>("/agents/brainos/import", payload);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents"] }),
  });
}

/** 등록된 Brain OS 에이전트에 메시지 파견 */
export function useDispatchChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      agentId: number;
      message: string;
      session_id?: string;
      company_id?: number;
    }): Promise<{ task: DispatchTask; response: Record<string, unknown> | null }> => {
      const { data } = await api.post(`/agents/${vars.agentId}/dispatch-chat`, {
        message: vars.message,
        session_id: vars.session_id,
        company_id: vars.company_id,
      });
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dispatch-tasks"] }),
  });
}

/** 파견 이력 */
export function useDispatchTasks(agentId?: number) {
  return useQuery({
    queryKey: ["dispatch-tasks", agentId ?? null],
    queryFn: async (): Promise<DispatchTask[]> => {
      try {
        const params: Record<string, number> = {};
        if (agentId !== undefined) params.agent_id = agentId;
        const { data } = await api.get<DispatchTask[]>("/agents/dispatch-tasks", { params });
        return data;
      } catch {
        return [];
      }
    },
  });
}

/** 원격 태스크 상태 갱신 */
export function useRefreshDispatchTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: number): Promise<DispatchTask> => {
      const { data } = await api.post<DispatchTask>(`/agents/dispatch-tasks/${taskId}/refresh`);
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dispatch-tasks"] }),
  });
}
