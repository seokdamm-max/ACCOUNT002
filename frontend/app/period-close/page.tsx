"use client";

import { useMemo, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  usePeriodCloses,
  useClosePeriod,
  useReopenPeriod,
} from "@/lib/hooks/usePeriodClose";
import GuideBox from "@/components/common/GuideBox";
import Link from "next/link";

const thisYear = new Date().getFullYear();

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function PeriodClosePage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(thisYear);
  const { data: closes = [] } = usePeriodCloses(selectedDbId, year);
  const close = useClosePeriod();
  const reopen = useReopenPeriod();

  const closedMonths = useMemo(() => {
    const m = new Map<number, boolean>();
    for (const c of closes) m.set(c.month, c.is_closed);
    return m;
  }, [closes]);

  if (selectedDbId == null) {
    return (
      <div className="flex h-64 items-center justify-center text-[14px] text-slate-400">
        상단에서 업체를 선택하세요.
      </div>
    );
  }

  async function onClose(month: number) {
    if (!confirm(`${year}년 ${month}월을 마감하시겠습니까?\n마감 후에는 해당 월의 전표·자금·세금계산서·급여 입력/수정이 잠깁니다.`)) return;
    try {
      await close.mutateAsync({ company_id: selectedDbId!, year, month });
    } catch (e) {
      alert(errDetail(e));
    }
  }

  async function onReopen(month: number) {
    if (!confirm(`${year}년 ${month}월 마감을 해제하시겠습니까? (주관리자만 가능)`)) return;
    try {
      await reopen.mutateAsync({ company_id: selectedDbId!, year, month });
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
        >
          {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>{y}년</option>
          ))}
        </select>
        <span className="text-[13px] font-semibold text-slate-700">{companyName}</span>
        <span className="text-[12px] text-slate-400">월마감 / 전기 잠금</span>
      </div>

      <GuideBox
        storageKey="period-close"
        title="월마감 절차 안내"
        steps={[
          <>마감 전에 <Link href="/close-docs" className="font-semibold text-indigo-600 underline">마감 자료</Link>에서 <b>자동 준비현황</b>(세금계산서·통장·카드·급여 등)이 모두 준비됐는지 확인하세요.</>,
          "카드내역·매칭에서 미매칭 건이 없는지, 자금일보 통장이 계좌별로 반영됐는지 점검합니다.",
          "이상 없으면 해당 월 '마감하기'로 잠급니다.",
        ]}
        note={
          <>
            월을 <b>마감</b>하면 해당 월의 전표·자금일보·세금계산서·급여·사업소득 입력/수정/삭제가 잠깁니다(통장 일괄가져오기도 해당 월 행은 건너뜀).
            마감 해제는 <b>주관리자(ADMIN)</b>만 할 수 있습니다.
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
          const isClosed = closedMonths.get(month) === true;
          return (
            <div
              key={month}
              className={`rounded-xl border p-4 shadow-sm ${
                isClosed ? "border-rose-200 bg-rose-50" : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[15px] font-semibold text-slate-700">{month}월</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isClosed ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {isClosed ? "🔒 마감" : "열림"}
                </span>
              </div>
              <div className="mt-3">
                {isClosed ? (
                  <button
                    onClick={() => onReopen(month)}
                    disabled={reopen.isPending}
                    className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px] text-slate-600 hover:bg-white disabled:opacity-50"
                  >
                    마감 해제
                  </button>
                ) : (
                  <button
                    onClick={() => onClose(month)}
                    disabled={close.isPending}
                    className="w-full rounded-md bg-rose-600 px-2 py-1.5 text-[12px] font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                  >
                    마감하기
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
