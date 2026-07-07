"use client";

import { useMemo, useState } from "react";
import {
  useFundCategories,
  useCreateFundCategory,
  useUpdateFundCategory,
  useDeleteFundCategory,
  groupCategories,
  type FundCategory,
} from "@/lib/hooks/useFundCategories";

// 대분류 → 중분류(항목) 프리셋
const PRESET_GROUPS: { group: string; items: string[] }[] = [
  { group: "인건비", items: ["급여", "4대보험", "상여금", "퇴직금"] },
  { group: "세금", items: ["부가세", "법인세", "사업소득세", "근로소득세", "지방소득세"] },
  { group: "운영비", items: ["임대료", "기장료", "통신비", "지급수수료", "수도광열비"] },
  { group: "매출/수입", items: ["매출입금", "이자수익"] },
  { group: "기타", items: ["차입", "상환", "기타"] },
];

interface Props {
  companyId: number;
  onClose: () => void;
}

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function FundCategoryModal({ companyId, onClose }: Props) {
  const { data: cats = [] } = useFundCategories(companyId);
  const create = useCreateFundCategory();
  const update = useUpdateFundCategory();
  const del = useDeleteFundCategory();
  const [group, setGroup] = useState("");
  const [name, setName] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editGroup, setEditGroup] = useState("");
  const [editName, setEditName] = useState("");
  const [search, setSearch] = useState("");

  // 기존 대분류 제안용(datalist)
  const groupOptions = useMemo(
    () => Array.from(new Set(cats.map((c) => c.group_name?.trim()).filter(Boolean) as string[])),
    [cats]
  );

  const q = search.trim().toLowerCase();
  const shown = q
    ? cats.filter(
        (c) =>
          c.name.toLowerCase().includes(q) || (c.group_name ?? "").toLowerCase().includes(q)
      )
    : cats;
  const grouped = groupCategories(shown);

  async function add() {
    const n = name.trim();
    if (!n) return;
    try {
      await create.mutateAsync({
        company_id: companyId,
        group_name: group.trim() || null,
        name: n,
        sort_order: cats.length,
      });
      setName("");
      // 대분류는 연속 입력 편의를 위해 유지
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function addPresets() {
    const existing = new Set(cats.map((c) => c.name));
    const flat = PRESET_GROUPS.flatMap((g) => g.items.map((item) => ({ group: g.group, item })));
    const toAdd = flat.filter((x) => !existing.has(x.item));
    if (toAdd.length === 0) return alert("기본 항목이 이미 모두 있습니다.");
    try {
      for (let i = 0; i < toAdd.length; i++) {
        await create.mutateAsync({
          company_id: companyId,
          group_name: toAdd[i].group,
          name: toAdd[i].item,
          sort_order: cats.length + i,
        });
      }
    } catch (e) {
      alert(errDetail(e));
    }
  }

  function startEdit(c: FundCategory) {
    setEditId(c.id);
    setEditGroup(c.group_name ?? "");
    setEditName(c.name);
  }

  async function saveEdit(c: FundCategory) {
    const n = editName.trim();
    if (!n) return;
    try {
      await update.mutateAsync({ id: c.id, patch: { group_name: editGroup.trim() || null, name: n } });
      setEditId(null);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function remove(c: FundCategory) {
    if (!confirm(`'${c.name}' 항목을 삭제하시겠습니까? (이미 입력된 거래의 항목 값은 그대로 남습니다)`)) return;
    try {
      await del.mutateAsync(c.id);
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">항목 관리</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {/* 추가: 대분류 + 항목명 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500">대분류</label>
              <input
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                list="fund-cat-groups"
                placeholder="예: 인건비"
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
              />
              <datalist id="fund-cat-groups">
                {groupOptions.map((g) => <option key={g} value={g} />)}
              </datalist>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500">항목명(중분류)</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && add()}
                placeholder="예: 급여"
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
              />
            </div>
          </div>
          <button
            onClick={add}
            disabled={create.isPending || !name.trim()}
            className="mt-2.5 w-full rounded-md bg-indigo-600 py-2 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {create.isPending ? "추가 중…" : "+ 항목 추가"}
          </button>
        </div>
        {cats.length === 0 && (
          <button onClick={addPresets} className="mt-2 text-[12px] text-indigo-600 hover:underline">
            + 기본 항목 한 번에 추가 (인건비·세금·운영비 등)
          </button>
        )}

        {/* 검색 */}
        <div className="mt-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 대분류·항목 검색"
            className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
          />
        </div>

        {/* 목록: 대분류별 그룹 헤더 */}
        <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
          {cats.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-slate-400">등록된 항목이 없습니다.</p>
          ) : shown.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-slate-400">검색 결과가 없습니다.</p>
          ) : (
            grouped.map(({ group: g, items }) => (
              <div key={g}>
                <div className="px-1 py-1 text-[11px] font-semibold text-slate-400">{g}</div>
                <div className="space-y-1">
                  {items.map((c) => (
                    <div key={c.id} className="flex items-center gap-2 rounded-md border border-slate-100 px-3 py-1.5">
                      {editId === c.id ? (
                        <>
                          <input
                            value={editGroup}
                            onChange={(e) => setEditGroup(e.target.value)}
                            list="fund-cat-groups"
                            placeholder="대분류"
                            className="w-24 rounded-md border border-slate-300 px-2 py-1 text-[13px]"
                          />
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && saveEdit(c)}
                            className="flex-1 rounded-md border border-slate-300 px-2 py-1 text-[13px]"
                            autoFocus
                          />
                          <button onClick={() => saveEdit(c)} className="text-[12px] text-indigo-600">저장</button>
                          <button onClick={() => setEditId(null)} className="text-[12px] text-slate-400">취소</button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 text-[13px] text-slate-700">
                            {c.name}
                            {c.company_id === null && <span className="ml-1 text-[10px] text-slate-400">(공통)</span>}
                          </span>
                          <button onClick={() => startEdit(c)} className="text-[12px] text-slate-500 hover:text-indigo-600">수정</button>
                          <button onClick={() => remove(c)} className="text-[12px] text-slate-400 hover:text-rose-600">삭제</button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
        </div>
      </div>
    </div>
  );
}
