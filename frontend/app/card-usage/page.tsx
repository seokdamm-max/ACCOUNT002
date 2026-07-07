"use client";

import { useRef, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import GuideBox from "@/components/common/GuideBox";
import {
  useCardUsage,
  useCardUnmatched,
  useCardVerify,
  useImportCardUsage,
  useMatchCards,
  useUnmatchCard,
  useDeleteCardUsage,
  type CardType,
  type CardMatchStatus,
} from "@/lib/hooks/useCardUsage";

const now = new Date();
const won = (n: number | string) => Math.round(Number(n) || 0).toLocaleString("ko-KR");

const STATUS_META: Record<CardMatchStatus, { label: string; cls: string }> = {
  MATCHED: { label: "매칭됨", cls: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  PENDING: { label: "결제대기", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  UNMATCHED: { label: "미매칭", cls: "bg-amber-50 text-amber-700 border-amber-200" },
};

const TYPE_META: Record<CardType, { label: string; cls: string }> = {
  DEBIT: { label: "체크", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  CREDIT: { label: "신용", cls: "bg-violet-50 text-violet-700 border-violet-200" },
};

export default function CardUsagePage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const { data: cards = [], isLoading } = useCardUsage(selectedDbId, { year, month });
  const { data: queues } = useCardUnmatched(selectedDbId, year, month);
  const { data: verify } = useCardVerify(selectedDbId, year, month);

  const importCard = useImportCardUsage();
  const matchCards = useMatchCards();
  const unmatchCard = useUnmatchCard();
  const deleteCard = useDeleteCardUsage();

  const [defaultType, setDefaultType] = useState<CardType>("DEBIT");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  async function onFilePicked(file: File | undefined) {
    if (!file || selectedDbId == null) return;
    setBusy(true);
    try {
      const r = await importCard.mutateAsync({ companyId: selectedDbId, file, defaultType });
      alert(`업로드 완료 · 신규 ${r.created}건 / 중복 ${r.duplicates}건 / 건너뜀 ${r.skipped}건`);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "업로드 실패");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function runMatch() {
    if (selectedDbId == null) return;
    setBusy(true);
    try {
      const r = await matchCards.mutateAsync({ companyId: selectedDbId, year, month });
      alert(`매칭 완료 · 매칭 ${r.matched}건 / 결제대기(신용) ${r.pending}건 / 스캔 ${r.cards_scanned}건`);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "매칭 실패");
    } finally {
      setBusy(false);
    }
  }

  const yearOpts = Array.from({ length: 6 }, (_, i) => now.getFullYear() - i);

  return (
    <div className="space-y-5">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">카드내역 · 매칭</h1>
          <p className="text-[12px] text-slate-400">
            {companyName} · 체크카드 승인건을 자금일보(통장) 출금과 매칭해 이중계상을 방지합니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-md border border-slate-200 px-2 py-1.5 text-[13px]"
          >
            {yearOpts.map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-md border border-slate-200 px-2 py-1.5 text-[13px]"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>{m}월</option>
            ))}
          </select>
        </div>
      </div>

      <GuideBox
        storageKey="card-usage"
        title="카드명세 준비·업로드 안내"
        steps={[
          "각 카드사 홈페이지/앱에서 해당 월 이용내역(명세)을 엑셀/CSV로 내려받으세요.",
          "위 '기본 카드 유형'(체크/신용)을 고르고 '카드명세 업로드'로 파일을 올리면 승인일·가맹점·금액·카드사가 자동 인식됩니다.",
          "'매칭 실행'으로 체크카드 승인건을 자금일보(통장) 출금과 매칭해 비용 이중계상을 방지하세요.",
        ]}
        note={
          <>
            <b>인식 컬럼</b>: 승인일 · 가맹점 · 이용금액 · 승인번호 · 카드구분(신용/체크).
            여러 장을 함께 올려도 <b>카드사·끝4자리</b>로 구분됩니다. 신용카드는 월 일괄결제라 결제대기로 표시됩니다.
          </>
        }
      />
      {/* 업로드 · 매칭 액션 */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <select
          value={defaultType}
          onChange={(e) => setDefaultType(e.target.value as CardType)}
          className="rounded-md border border-slate-200 px-2 py-1.5 text-[13px]"
          title="파일에 구분 열이 없을 때 적용할 기본 카드 유형"
        >
          <option value="DEBIT">기본: 체크카드</option>
          <option value="CREDIT">기본: 신용카드</option>
        </select>
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="rounded-md bg-slate-800 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-slate-700 disabled:opacity-50"
        >
          카드명세 업로드 (엑셀/CSV)
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={(e) => onFilePicked(e.target.files?.[0])}
        />
        <button
          onClick={runMatch}
          disabled={busy}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          매칭 실행
        </button>
        <span className="text-[12px] text-slate-400">
          체크카드 승인 = 금액 일치 · 날짜 ±1일 · 가맹점 유사도 기준. 신용카드는 결제대기 처리.
        </span>
      </div>

      {/* 검증 리포트 */}
      {verify && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-[13px] font-semibold text-slate-700">월마감 검증 리포트</h2>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                verify.reconciled
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-red-300 bg-red-50 text-red-700"
              }`}
            >
              {verify.reconciled ? "대사 일치" : "대사 불일치"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="체크카드 승인합계" value={won(verify.card_debit_total)} />
            <Stat label="매칭 통장출금 합계" value={won(verify.matched_fund_total)} />
            <Stat label="신용카드 합계" value={won(verify.card_credit_total)} sub={`결제대기 ${verify.pending_credit_count}건`} />
            <Stat
              label="미매칭 체크카드"
              value={won(verify.unmatched_debit_total)}
              sub={`${verify.unmatched_debit_count}건`}
              warn={verify.unmatched_debit_count > 0}
            />
          </div>
          {verify.review_fund_count > 0 && (
            <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
              ⚠ 통장에 카드결제로 보이나 카드내역에 없는 출금 {verify.review_fund_count}건 · {won(verify.review_fund_total)}원 —
              카드명세 누락 또는 비카드 지출인지 확인하세요(이중계상 위험).
            </div>
          )}
        </div>
      )}

      {/* 카드내역 표 */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-semibold text-slate-700">
          카드 사용내역 {cards.length > 0 && <span className="text-slate-400">({cards.length}건)</span>}
        </div>
        {isLoading ? (
          <div className="py-12 text-center text-[13px] text-slate-400">불러오는 중…</div>
        ) : cards.length === 0 ? (
          <div className="py-12 text-center text-[13px] text-slate-400">
            해당 월 카드내역이 없습니다. 카드명세를 업로드하세요.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-left text-slate-500">
                  <th className="px-4 py-2 font-medium">승인일</th>
                  <th className="px-3 py-2 font-medium">구분</th>
                  <th className="px-3 py-2 font-medium">카드사</th>
                  <th className="px-3 py-2 font-medium">가맹점</th>
                  <th className="px-3 py-2 text-right font-medium">금액</th>
                  <th className="px-3 py-2 font-medium">상태</th>
                  <th className="px-3 py-2 font-medium">관리</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => {
                  const sm = STATUS_META[c.match_status];
                  const tm = TYPE_META[c.card_type];
                  return (
                    <tr key={c.id} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="px-4 py-2 tabular-nums text-slate-600">{c.usage_date}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[11px] ${tm.cls}`}>{tm.label}</span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{c.card_issuer ?? "-"}</td>
                      <td className="px-3 py-2 text-slate-700">{c.merchant ?? "-"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-800">{won(c.amount)}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded border px-1.5 py-0.5 text-[11px] ${sm.cls}`}>{sm.label}</span>
                      </td>
                      <td className="px-3 py-2">
                        {c.match_status === "MATCHED" ? (
                          <button
                            onClick={() => unmatchCard.mutate(c.id)}
                            className="text-[12px] text-slate-500 hover:text-slate-700"
                          >
                            매칭해제
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              if (confirm("이 카드내역을 삭제할까요?")) deleteCard.mutate(c.id);
                            }}
                            className="text-[12px] text-red-500 hover:text-red-600"
                          >
                            삭제
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 미매칭 큐 */}
      {queues && (queues.unmatched_cards.length > 0 || queues.review_fund.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-semibold text-slate-700">
              미매칭 카드승인 <span className="text-slate-400">({queues.unmatched_cards.length})</span>
            </div>
            {queues.unmatched_cards.length === 0 ? (
              <div className="py-8 text-center text-[12px] text-slate-400">없음</div>
            ) : (
              <ul className="divide-y divide-slate-50">
                {queues.unmatched_cards.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-4 py-2 text-[12px]">
                    <span className="text-slate-600">
                      {c.usage_date} · {c.merchant ?? "-"}
                      <span className={`ml-1.5 rounded border px-1 py-0.5 text-[10px] ${STATUS_META[c.match_status].cls}`}>
                        {STATUS_META[c.match_status].label}
                      </span>
                    </span>
                    <span className="tabular-nums text-slate-700">{won(c.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-2.5 text-[13px] font-semibold text-slate-700">
              통장 카드후보 미매칭 <span className="text-slate-400">({queues.review_fund.length})</span>
            </div>
            {queues.review_fund.length === 0 ? (
              <div className="py-8 text-center text-[12px] text-slate-400">없음</div>
            ) : (
              <ul className="divide-y divide-slate-50">
                {queues.review_fund.map((f) => (
                  <li key={f.id} className="flex items-center justify-between px-4 py-2 text-[12px]">
                    <span className="text-slate-600">
                      {f.txn_date} · {f.counterparty ?? f.description ?? "-"}
                    </span>
                    <span className="tabular-nums text-slate-700">{won(f.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50/50 px-3 py-2">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`text-[15px] font-semibold tabular-nums ${warn ? "text-amber-700" : "text-slate-800"}`}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}
