"use client";

import { useEffect, useRef, useState } from "react";
import { groupCategories, type FundCategory } from "@/lib/hooks/useFundCategories";

interface Props {
  value: string; // 현재 선택된 항목명 ("" = 미분류)
  categories: FundCategory[];
  onChange: (value: string) => void; // "" = 미분류
  onCustom?: () => void; // "기타(직접입력)" 선택 시
  className?: string; // 버튼 색/크기(상태색 등)
  title?: string;
  placeholder?: string;
}

/**
 * 항목 선택 드롭다운 — 대분류는 접혀 있고, 클릭하면 펼쳐져 중분류를 보여준다.
 * (네이티브 select 의 optgroup 은 접을 수 없어 커스텀 구현.)
 */
export default function CategorySelect({
  value,
  categories,
  onChange,
  onCustom,
  className = "",
  title,
  placeholder = "미분류",
}: Props) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // top 또는 bottom 중 하나로 앵커(아래 공간 부족 시 위로 펼침). maxH 로 화면 내 높이 제한.
  const [pos, setPos] = useState<
    { left: number; width: number; maxH: number; top?: number; bottom?: number } | null
  >(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const groups = groupCategories(categories);
  const groupOf = (v: string): string | null =>
    groups.find((g) => g.items.some((c) => c.name === v))?.group ?? null;

  function computePos() {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return null;
    const GAP = 4;
    const MAX = 288; // max-h-72
    const spaceBelow = window.innerHeight - r.bottom - 8;
    const spaceAbove = r.top - 8;
    const base = { left: r.left, width: Math.max(r.width, 200) };
    // 아래가 충분하거나 위보다 넓으면 아래로, 아니면 위로 펼친다
    if (spaceBelow >= 200 || spaceBelow >= spaceAbove) {
      return { ...base, top: r.bottom + GAP, maxH: Math.max(120, Math.min(MAX, spaceBelow)) };
    }
    return { ...base, bottom: window.innerHeight - r.top + GAP, maxH: Math.max(120, Math.min(MAX, spaceAbove)) };
  }

  function openMenu(e: React.MouseEvent) {
    e.stopPropagation();
    setPos(computePos());
    const g = groupOf(value); // 현재 선택된 항목의 대분류는 펼친 채로 시작
    setExpanded(g ? new Set([g]) : new Set());
    setOpen(true);
  }
  const close = () => setOpen(false);

  // 페이지 스크롤/리사이즈 시 버튼에 맞춰 위치를 다시 잡는다.
  // (패널 내부 스크롤은 무시 — 항목을 스크롤해서 선택할 수 있어야 하므로)
  useEffect(() => {
    if (!open) return;
    const reposition = (e?: Event) => {
      if (e && panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) {
        return; // 패널 내부 스크롤은 무시
      }
      const next = computePos();
      if (!next) {
        close();
        return;
      }
      setPos(next);
    };
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open]);

  function pick(v: string, e: React.MouseEvent) {
    e.stopPropagation();
    onChange(v);
    close();
  }
  function toggleGroup(g: string, e: React.MouseEvent) {
    e.stopPropagation();
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={openMenu}
        title={title}
        className={`flex w-full items-center gap-1 rounded-md border text-left ${className}`}
      >
        <span className="truncate">{value || placeholder}</span>
        <span className="ml-auto text-[9px] opacity-60">▾</span>
      </button>
      {open && pos && (
        <>
          <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); close(); }} />
          <div
            ref={panelRef}
            className="fixed z-50 min-w-[200px] overflow-auto rounded-md border border-slate-200 bg-white py-1 text-[12px] shadow-lg"
            style={{ top: pos.top, bottom: pos.bottom, left: pos.left, minWidth: pos.width, maxHeight: pos.maxH }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => pick("", e)}
              className={`block w-full px-3 py-1.5 text-left hover:bg-slate-50 ${!value ? "font-medium text-indigo-600" : "text-slate-500"}`}
            >
              미분류
            </button>
            {groups.map(({ group, items }) => {
              const isOpen = expanded.has(group);
              const hasSel = items.some((c) => c.name === value);
              return (
                <div key={group} className="border-t border-slate-50">
                  <button
                    type="button"
                    onClick={(e) => toggleGroup(group, e)}
                    className={`flex w-full items-center gap-1 px-2 py-1.5 text-left font-medium hover:bg-slate-50 ${hasSel ? "text-indigo-600" : "text-slate-600"}`}
                  >
                    <span className="w-3 text-[9px] text-slate-400">{isOpen ? "▾" : "▸"}</span>
                    <span className="truncate">{group}</span>
                    <span className="ml-auto text-[10px] text-slate-300">{items.length}</span>
                  </button>
                  {isOpen &&
                    items.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={(e) => pick(c.name, e)}
                        className={`block w-full py-1.5 pl-8 pr-3 text-left hover:bg-indigo-50 ${value === c.name ? "font-medium text-indigo-600" : "text-slate-600"}`}
                      >
                        {c.name}
                      </button>
                    ))}
                </div>
              );
            })}
            {onCustom && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); close(); onCustom(); }}
                className="block w-full border-t border-slate-100 px-3 py-1.5 text-left text-slate-500 hover:bg-slate-50"
              >
                기타 (직접입력)
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
