"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useCloseDocs,
  useCloseReadiness,
  useCreateCloseItem,
  useUpdateCloseItem,
  useDeleteCloseItem,
  useUploadCloseFile,
  useDeleteCloseFile,
  downloadCloseFile,
  type CloseChecklistItem,
  type CloseStatus,
  type ReadinessStatus,
} from "@/lib/hooks/useCloseDocs";

const now = new Date();
const STATUS_META: Record<CloseStatus, { label: string; cls: string }> = {
  PENDING: { label: "대기", cls: "bg-amber-50 text-amber-700 border-amber-200" },
  RECEIVED: { label: "완료", cls: "bg-emerald-50 text-emerald-700 border-emerald-300" },
  NA: { label: "해당없음", cls: "bg-slate-100 text-slate-500 border-slate-200" },
};

// 준비현황 상태 배지
const READY_META: Record<ReadinessStatus, { label: string; cls: string; dot: string }> = {
  READY: { label: "준비됨", cls: "bg-emerald-50 text-emerald-700 border-emerald-300", dot: "bg-emerald-500" },
  WARN: { label: "확인 필요", cls: "bg-amber-50 text-amber-700 border-amber-300", dot: "bg-amber-500" },
  EMPTY: { label: "미입력", cls: "bg-slate-50 text-slate-500 border-slate-200", dot: "bg-slate-300" },
  INFO: { label: "참고", cls: "bg-sky-50 text-sky-600 border-sky-200", dot: "bg-sky-400" },
};

// doc_type → 입력 페이지 링크 · 아이콘 · 자료 준비 안내
const DOC_META: Record<string, { label: string; icon: string; href: string; guide: string }> = {
  TAX_SALES: { label: "매출 세금계산서", icon: "🧾", href: "/tax-invoices", guide: "세금계산서 메뉴 → 홈택스 수집(팝빌) 또는 수기 입력" },
  TAX_PURCHASE: { label: "매입 세금계산서", icon: "🧾", href: "/tax-invoices", guide: "세금계산서 메뉴 → 홈택스 수집(팝빌) 또는 수기 입력" },
  SALES_RECEIPT: { label: "카드·현금매출", icon: "💳", href: "/sales-receipts", guide: "카드·현금매출 메뉴 → 엑셀/CSV 업로드" },
  BANK: { label: "통장 거래내역", icon: "🏦", href: "/fund", guide: "자금일보 → 계좌 선택 후 통장 엑셀 가져오기" },
  CARD_USAGE: { label: "법인카드 사용내역", icon: "💳", href: "/card-usage", guide: "카드내역·매칭 → 카드명세 업로드 후 '매칭 실행'" },
  PAYROLL: { label: "급여대장", icon: "💰", href: "/payroll", guide: "급여 관리 → 직원 급여 계산" },
  WITHHOLDING: { label: "원천세", icon: "📑", href: "/withholding", guide: "급여·사업소득 입력 시 자동 집계(별도 업로드 불필요)" },
  INSURANCE4: { label: "4대보험", icon: "🛡️", href: "/insurance-report", guide: "직원 관리에서 입·퇴사일 등록 시 자동 산출" },
};

function fmtSize(n: number): string {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}

export default function CloseDocsPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 기본: 이번 달
  const { data: items = [], isLoading } = useCloseDocs(selectedDbId, year, month);
  const { data: readiness = [] } = useCloseReadiness(selectedDbId, year, month);
  const readyByType = new Map(readiness.map((r) => [r.doc_type, r]));

  const createItem = useCreateCloseItem();
  const updateItem = useUpdateCloseItem();
  const deleteItem = useDeleteCloseItem();
  const upload = useUploadCloseFile();
  const deleteFile = useDeleteCloseFile();

  const [newTitle, setNewTitle] = useState("");
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const targetItemRef = useRef<number | null>(null);

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  const received = items.filter((i) => i.status === "RECEIVED").length;
  const relevant = items.filter((i) => i.status !== "NA").length;

  function triggerUpload(itemId: number) {
    targetItemRef.current = itemId;
    fileRef.current?.click();
  }

  async function onFilePicked(file: File | undefined) {
    const itemId = targetItemRef.current;
    if (!file || itemId == null) return;
    setUploadingId(itemId);
    try {
      await upload.mutateAsync({ itemId, file });
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "업로드 실패");
    } finally {
      setUploadingId(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function addCustom() {
    const t = newTitle.trim();
    if (!t) return;
    try {
      await createItem.mutateAsync({ company_id: selectedDbId!, year, month, title: t });
      setNewTitle("");
    } catch {
      alert("항목 추가에 실패했습니다.");
    }
  }

  async function setStatus(item: CloseChecklistItem, status: CloseStatus) {
    await updateItem.mutateAsync({ id: item.id, patch: { status } });
  }
  async function saveMemo(item: CloseChecklistItem, memo: string) {
    if ((item.memo ?? "") === memo) return;
    await updateItem.mutateAsync({ id: item.id, patch: { memo: memo || null } });
  }

  return (
    <div className="space-y-5 pb-24">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">마감 자료</h1>
          <p className="text-[12px] text-slate-500">
            {companyName} · {year}년 {month}월 받아야 할 자료 정리 · 문서 보관
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
            {Array.from({ length: 6 }, (_, i) => now.getFullYear() - i).map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>{m}월</option>
            ))}
          </select>
        </div>
      </div>

      {/* 진행 요약 */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-600">
        받은 자료 <span className="font-semibold text-emerald-600">{received}</span> / 필요 {relevant}건
        <span className="ml-2 text-[12px] text-slate-400">(해당없음 제외)</span>
      </div>

      {/* 자동 준비현황 — 위 단계에서 실제 입력된 값으로 자동 판정 */}
      {readiness.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="mb-1 flex items-center gap-2">
            <h2 className="text-[13px] font-semibold text-slate-700">자동 준비현황</h2>
            <span className="text-[11px] text-slate-400">각 메뉴에 입력된 {year}년 {month}월 데이터를 자동 집계했습니다. 카드를 눌러 해당 메뉴로 이동하세요.</span>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {readiness.map((r) => {
              const meta = DOC_META[r.doc_type];
              const rm = READY_META[r.status];
              if (!meta) return null;
              return (
                <Link
                  key={r.doc_type}
                  href={meta.href}
                  className="group rounded-lg border border-slate-200 bg-white p-3 transition hover:border-indigo-300 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-slate-700">{meta.icon} {meta.label}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] ${rm.cls}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${rm.dot}`} />{rm.label}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[12px] text-slate-500">{r.detail}</div>
                  <div className="mt-1 text-[10px] text-slate-400 group-hover:text-indigo-500">{meta.guide} →</div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* 목록 */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {isLoading ? (
          <div className="py-10 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : (
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">자료</th>
                <th className="w-[200px] px-4 py-2 font-medium">상태</th>
                <th className="px-4 py-2 font-medium">메모</th>
                <th className="px-4 py-2 font-medium">첨부</th>
                <th className="w-[110px] px-4 py-2 text-right font-medium">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-700">{item.title}</div>
                    {!item.is_default && <span className="text-[10px] text-slate-400">추가 항목</span>}
                    {(() => {
                      const r = readyByType.get(item.doc_type);
                      if (!r) return null;
                      const rm = READY_META[r.status];
                      return (
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1 rounded border px-1 py-0.5 text-[10px] ${rm.cls}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${rm.dot}`} />자동감지: {r.detail}
                          </span>
                          {(r.status === "READY" || r.status === "WARN") && item.status === "PENDING" && (
                            <button onClick={() => setStatus(item, "RECEIVED")} className="text-[10px] text-emerald-600 hover:underline">완료 반영</button>
                          )}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {(["PENDING", "RECEIVED", "NA"] as CloseStatus[]).map((s) => (
                        <button
                          key={s}
                          onClick={() => setStatus(item, s)}
                          className={`rounded-md border px-2 py-1 text-[11px] ${
                            item.status === s ? STATUS_META[s].cls + " font-medium" : "border-slate-200 text-slate-400 hover:bg-slate-50"
                          }`}
                        >
                          {STATUS_META[s].label}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      defaultValue={item.memo ?? ""}
                      onBlur={(e) => saveMemo(item, e.target.value.trim())}
                      placeholder="메모"
                      className="w-full rounded-md border border-slate-200 px-2 py-1 text-[12px]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.attachments.map((a) => (
                        <span key={a.id} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
                          <button onClick={() => downloadCloseFile(a)} className="max-w-[160px] truncate hover:text-indigo-600 hover:underline" title={a.orig_name}>
                            📎 {a.orig_name}
                          </button>
                          <span className="text-slate-400">{fmtSize(a.size)}</span>
                          <button onClick={() => { if (confirm("첨부를 삭제할까요?")) deleteFile.mutate(a.id); }} className="text-slate-300 hover:text-rose-600">✕</button>
                        </span>
                      ))}
                      <button
                        onClick={() => triggerUpload(item.id)}
                        disabled={uploadingId === item.id}
                        className="rounded-md border border-dashed border-slate-300 px-2 py-1 text-[11px] text-slate-500 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50"
                      >
                        {uploadingId === item.id ? "업로드 중…" : "＋ 파일"}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!item.is_default && (
                      <button
                        onClick={() => { if (confirm(`'${item.title}' 항목을 삭제할까요? (첨부도 함께 삭제)`)) deleteItem.mutate(item.id); }}
                        className="text-[12px] text-slate-400 hover:text-rose-600"
                      >
                        삭제
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* 커스텀 항목 추가 */}
        <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCustom()}
            placeholder="자료 항목 추가 (예: 임대차계약서)"
            className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
          />
          <button onClick={addCustom} disabled={createItem.isPending} className="rounded-md bg-indigo-600 px-3 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            추가
          </button>
        </div>
      </div>

      <p className="text-[11px] text-slate-400">
        업로드 가능 형식: xlsx · xls · csv · pdf · 이미지 · hwp · zip (최대 20MB). 파일을 올리면 자동으로 「완료」로 표시됩니다.
      </p>

      {/* 숨김 파일 입력 (항목별 업로드 공용) */}
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg,.hwp,.zip"
        className="hidden"
        onChange={(e) => onFilePicked(e.target.files?.[0])}
      />
    </div>
  );
}
