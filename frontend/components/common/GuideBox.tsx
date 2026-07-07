"use client";

import { useEffect, useState } from "react";

interface Props {
  /** 로컬 저장 키(페이지별로 접힘 상태 기억) */
  storageKey: string;
  title?: string;
  /** 준비/업로드 단계 안내 */
  steps?: React.ReactNode[];
  /** 인식 컬럼·형식 등 부가 안내 */
  note?: React.ReactNode;
  tone?: "indigo" | "amber" | "sky";
}

const TONE = {
  indigo: { box: "border-indigo-200 bg-indigo-50/60", head: "text-indigo-800", num: "bg-indigo-200 text-indigo-800" },
  amber: { box: "border-amber-200 bg-amber-50/70", head: "text-amber-800", num: "bg-amber-200 text-amber-800" },
  sky: { box: "border-sky-200 bg-sky-50/60", head: "text-sky-800", num: "bg-sky-200 text-sky-800" },
};

export default function GuideBox({ storageKey, title = "자료 준비·업로드 안내", steps, note, tone = "indigo" }: Props) {
  const [open, setOpen] = useState(true);
  const key = `guide-${storageKey}`;

  useEffect(() => {
    try {
      if (localStorage.getItem(key) === "0") setOpen(false);
    } catch { /* noop */ }
  }, [key]);

  function toggle() {
    setOpen((v) => {
      const nv = !v;
      try { localStorage.setItem(key, nv ? "1" : "0"); } catch { /* noop */ }
      return nv;
    });
  }

  const t = TONE[tone];

  return (
    <div className={`rounded-lg border ${t.box}`}>
      <button onClick={toggle} className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] font-semibold ${t.head}`}>
        <span>📋 {title}</span>
        <span className="text-[11px] font-normal opacity-70">{open ? "접기 ▲" : "펼치기 ▼"}</span>
      </button>
      {open && (
        <div className="space-y-2 px-4 pb-3 text-[12px] leading-relaxed text-slate-600">
          {steps && steps.length > 0 && (
            <ol className="space-y-1.5">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${t.num}`}>{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          )}
          {note && <div className="rounded-md border border-white/60 bg-white/70 px-3 py-2 text-[11px] text-slate-500">{note}</div>}
        </div>
      )}
    </div>
  );
}
