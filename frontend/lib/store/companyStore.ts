import { create } from "zustand";
import { persist } from "zustand/middleware";

type CompanyState = {
  // 항상 한 업체만 선택(업체별 작업 환경 분리). 초기엔 null이며 첫 업체로 자동 선택된다.
  selectedId: number | null;
  setSelected: (id: number | null) => void;
};

export const useCompanyStore = create<CompanyState>()(
  persist(
    (set) => ({
      selectedId: null,
      setSelected: (id) => set({ selectedId: id }),
    }),
    { name: "accagent-selected-company" }
  )
);
