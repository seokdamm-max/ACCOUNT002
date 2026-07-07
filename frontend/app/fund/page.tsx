"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useFundTransactions,
  fetchAllFund,
  useFundBalance,
  useFundSummary,
  useCreateFund,
  useUpdateFund,
  useDeleteFund,
  useImportFund,
  useAutoCategorize,
  type Currency,
  type Direction,
  type FundTxn,
} from "@/lib/hooks/useFund";
import FundEditModal from "@/components/fund/FundEditModal";
import FundCategoryModal from "@/components/fund/FundCategoryModal";
import FundCurrencyModal from "@/components/fund/FundCurrencyModal";
import FundAccountModal from "@/components/fund/FundAccountModal";
import CategorySelect from "@/components/fund/CategorySelect";
import GuideBox from "@/components/common/GuideBox";
import { useBankFormats } from "@/lib/hooks/useBankFormats";
import { useFundCategories } from "@/lib/hooks/useFundCategories";
import { useFundCurrencies, type FundCurrency } from "@/lib/hooks/useFundCurrencies";
import { useFundAccounts, useAccountBalances } from "@/lib/hooks/useFundAccounts";
import { api } from "@/lib/api";
import { buildFundReportHtml } from "@/lib/fundReportHtml";
import { currencyDecimals, sanitizeAmount, formatAmount } from "@/lib/amount";

function fmtWith(amount: string | number, currencies: FundCurrency[], code: string): string {
  const n = Number(amount);
  const digits = currencies.find((c) => c.code === code)?.decimals ?? (code === "KRW" ? 0 : 2);
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}


const today = () => new Date().toISOString().slice(0, 10);
const firstOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
};

const DIR_LABEL = (d: string) => (d === "IN" ? "입금" : "출금");

// 항목 상태별 색상 구분: 직접 수정 / 거래처 자동분류 / 기본값(미분류)
function catCellStyle(t: { category: string | null; category_edited: boolean }) {
  if (t.category_edited)
    return { cls: "border-indigo-300 bg-indigo-50 font-medium text-indigo-700", title: "직접 수정한 항목" };
  if (t.category)
    return { cls: "border-emerald-300 bg-emerald-50 text-emerald-700", title: "거래처 자동 분류 항목" };
  return { cls: "border-slate-200 bg-white text-slate-400", title: "기본값 (미분류)" };
}

export default function FundPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [filter, setFilter] = useState<Currency | "ALL">("ALL");
  // 기간검색(입출금일 범위). 기본: 이번 달 1일 ~ 오늘.
  const [start, setStart] = useState(firstOfMonth());
  const [end, setEnd] = useState(today());
  // 자금일보 출력 전용 "작성일" 표기(데이터 필터 아님). 기본: 오늘, 수정 가능.
  // 귀속일은 출력물에서 일자별로 자동 계산(각 조회일자 +1일).
  const [reportWrittenDate, setReportWrittenDate] = useState(today());
  const [pageSize, setPageSize] = useState(20); // 페이지당 행 수 (20/30/50)
  const [page, setPage] = useState(1);

  // 자금일보 열 너비(사용자 조절, localStorage 저장)
  const COLS = useMemo(
    () => [
      { id: "date", label: "입출금일", def: 130 },
      { id: "currency", label: "통화", def: 72 },
      { id: "direction", label: "구분", def: 72 },
      { id: "amount", label: "금액", def: 140, right: true },
      { id: "balance", label: "잔액", def: 130, right: true },
      { id: "category", label: "항목", def: 160 },
      { id: "counterparty", label: "거래처/지갑", def: 150 },
      { id: "memo", label: "메모", def: 160 },
      { id: "action", label: "관리", def: 110, right: true },
    ] as { id: string; label: string; def: number; right?: boolean }[],
    []
  );
  const [colW, setColW] = useState<Record<string, number>>({});
  useEffect(() => {
    const base: Record<string, number> = {};
    COLS.forEach((c) => (base[c.id] = c.def));
    try { Object.assign(base, JSON.parse(localStorage.getItem("fund-colw") || "{}")); } catch { /* noop */ }
    setColW(base);
  }, [COLS]);
  const cw = (id: string) => colW[id] ?? COLS.find((c) => c.id === id)?.def ?? 100;
  function startResize(e: React.MouseEvent, id: string) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = cw(id);
    const move = (ev: MouseEvent) => setColW((p) => ({ ...p, [id]: Math.max(48, startW + (ev.clientX - startX)) }));
    const up = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setColW((p) => { try { localStorage.setItem("fund-colw", JSON.stringify(p)); } catch { /* noop */ } return p; });
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }
  const resetColW = () => {
    const base: Record<string, number> = {};
    COLS.forEach((c) => (base[c.id] = c.def));
    setColW(base);
    try { localStorage.removeItem("fund-colw"); } catch { /* noop */ }
  };
  const { data: balances = [] } = useFundBalance(selectedDbId);
  // 조회 필터(내보내기·인쇄에서 재사용) — 입출금일(거래일) 기준
  const fundFilter = {
    currency: filter === "ALL" ? undefined : filter,
    txnStart: start,
    txnEnd: end,
  };
  // 조회 조건이 바뀌면 1페이지로 리셋 (서버 조회 전에 반영되도록 먼저 계산)
  useEffect(() => {
    setPage(1);
  }, [filter, start, end, pageSize, selectedDbId]);

  // 기간 전체를 받아 잔액·총액 계산 후 화면 페이지네이션
  const { data: fundPage, isLoading } = useFundTransactions(selectedDbId, fundFilter);
  const allRows = useMemo(() => fundPage?.items ?? [], [fundPage]);
  const totalCount = allRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageTxns = allRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  // 조회기간 요약(전기이월·입금합·출금합·기말잔액) — 입출금일 기준
  const { data: periodSummary } = useFundSummary(selectedDbId, {
    start, end, currency: filter === "ALL" ? undefined : filter, basis: "txn",
  });
  // 행별 누적 잔액(통화별). 입출금일 오름차순으로 전기이월부터 누적.
  const balanceById = useMemo(() => {
    const asc = [...allRows].sort((a, b) => {
      const da = a.txn_date, db = b.txn_date;
      if (da !== db) return da < db ? -1 : 1;
      const ta = a.txn_time ?? "", tb = b.txn_time ?? "";
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.id - b.id;
    });
    const run: Record<string, number> = {};
    for (const [cur, s] of Object.entries(periodSummary?.currencies ?? {})) run[cur] = s.opening;
    const map: Record<number, number> = {};
    for (const t of asc) {
      const cur = t.currency;
      run[cur] = (run[cur] ?? 0) + (t.direction === "IN" ? Number(t.amount) : -Number(t.amount));
      map[t.id] = run[cur];
    }
    return map;
  }, [allRows, periodSummary]);

  const create = useCreateFund();
  const update = useUpdateFund();
  const del = useDeleteFund();
  const importFund = useImportFund();
  const autoCat = useAutoCategorize();

  async function runAutoCategorize() {
    if (selectedDbId == null) return;
    try {
      const res = await autoCat.mutateAsync(selectedDbId);
      alert(`거래처 기반 자동 분류: ${res.updated}건 항목 지정`);
    } catch {
      alert("자동 분류에 실패했습니다.");
    }
  }
  const { data: categories = [] } = useFundCategories(selectedDbId);
  const { data: currencies = [] } = useFundCurrencies(selectedDbId);
  const { data: accounts = [] } = useFundAccounts(selectedDbId);
  const { data: acctBalances = [] } = useAccountBalances(selectedDbId);
  const [showCatModal, setShowCatModal] = useState(false);
  const [showCurModal, setShowCurModal] = useState(false);
  const [showAcctModal, setShowAcctModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false); // 계좌별 잔액 패널 열림/닫힘 (기본 닫힘)
  useEffect(() => {
    try { if (localStorage.getItem("fund-acct-open") === "1") setAcctOpen(true); } catch { /* noop */ }
  }, []);
  const toggleAcct = () =>
    setAcctOpen((v) => {
      const nv = !v;
      try { localStorage.setItem("fund-acct-open", nv ? "1" : "0"); } catch { /* noop */ }
      return nv;
    });
  const [importAccountId, setImportAccountId] = useState<number | "">("");
  const [formCustomCat, setFormCustomCat] = useState(false);
  const fmt = (amount: string | number, code: string) => fmtWith(amount, currencies, code);

  async function setRowCategory(t: FundTxn, value: string) {
    let cat: string | null = value;
    if (value === "__custom__") {
      const v = window.prompt("항목 직접 입력", t.category ?? "");
      if (v == null) return;
      cat = v.trim() || null;
    } else if (value === "") {
      cat = null;
    }
    try {
      await update.mutateAsync({ id: t.id, patch: { category: cat } });
    } catch {
      /* noop */
    }
  }
  const fileRef = useRef<HTMLInputElement>(null);
  const [editTxn, setEditTxn] = useState<FundTxn | null>(null);
  const { data: bankFormats = [] } = useBankFormats();
  const [bankFormatId, setBankFormatId] = useState<number | "">("");
  const [dedupeMode, setDedupeMode] = useState<"full" | "loose">("full");

  async function handleImport(file: File | undefined) {
    if (!file || selectedDbId == null) return;
    try {
      const res = await importFund.mutateAsync({
        companyId: selectedDbId,
        file,
        bankFormatId: bankFormatId === "" ? null : bankFormatId,
        accountId: importAccountId === "" ? null : importAccountId,
        dedupeMode,
      });
      const dup = res.duplicates ? `, 중복 제외 ${res.duplicates}건` : "";
      const skip = res.skipped ? `, 건너뜀 ${res.skipped}건` : "";
      alert(`등록 ${res.created}건${dup}${skip}`);
    } catch (err: unknown) {
      alert((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "가져오기 실패");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // 기간 내 통화별 합계(출력용)
  function periodTotals(rows: FundTxn[]) {
    const map: Record<string, { inT: number; outT: number }> = {};
    for (const c of currencies) map[c.code] = { inT: 0, outT: 0 };
    for (const t of rows) {
      const m = (map[t.currency] ??= { inT: 0, outT: 0 });
      if (t.direction === "IN") m.inT += Number(t.amount);
      else m.outT += Number(t.amount);
    }
    return map;
  }

  const [printing, setPrinting] = useState(false);
  async function printFundReport() {
    if (selectedDbId == null) return;
    setPrinting(true);
    try {
      const { data } = await api.get("/fund/report", {
        params: { company_id: selectedDbId, start_date: start, end_date: end, basis: "txn" },
      });
      const w = window.open("", "_blank", "width=940,height=780");
      if (!w) {
        alert("팝업이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도하세요.");
        return;
      }
      w.document.write(buildFundReportHtml(data, reportWrittenDate));
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 400);
    } catch {
      alert("자금일보 출력에 실패했습니다.");
    } finally {
      setPrinting(false);
    }
  }

  async function downloadFundXlsx() {
    if (selectedDbId == null) return;
    try {
      const res = await api.get("/fund/export", {
        params: { company_id: selectedDbId, start_date: start, end_date: end, basis: "txn" },
        responseType: "blob",
      });
      const url = URL.createObjectURL(
        new Blob([res.data as BlobPart], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        })
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `자금일보_${start}_${end}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("엑셀 다운로드에 실패했습니다.");
    }
  }

  async function exportCsv() {
    if (selectedDbId == null) return;
    let all: FundTxn[];
    try { all = await fetchAllFund(selectedDbId, fundFilter); } catch { alert("내보내기에 실패했습니다."); return; }
    const head = ["일자", "통화", "구분", "금액", "항목", "거래처/지갑", "메모"];
    const rows = all.map((t) => [
      t.txn_date,
      t.currency,
      DIR_LABEL(t.direction),
      String(t.amount),
      (t.category ?? "").replace(/"/g, '""'),
      (t.counterparty ?? "").replace(/"/g, '""'),
      (t.description ?? "").replace(/"/g, '""'),
    ]);
    const csv = [head, ...rows]
      .map((r) => r.map((c) => `"${c}"`).join(","))
      .join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${companyName}_자금일보_${start}~${end}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function printReport() {
    if (selectedDbId == null) return;
    let txns: FundTxn[];
    try { txns = await fetchAllFund(selectedDbId, fundFilter); } catch { alert("인쇄 데이터를 불러오지 못했습니다."); return; }
    const tot = periodTotals(txns);
    const summary = currencies.map((c) => {
      const m = tot[c.code] ?? { inT: 0, outT: 0 };
      return `<tr><td>${c.label}</td><td style="text-align:right">${fmt(m.inT, c.code)}</td><td style="text-align:right">${fmt(m.outT, c.code)}</td><td style="text-align:right;font-weight:600">${fmt(m.inT - m.outT, c.code)}</td></tr>`;
    }).join("");
    const body = txns
      .map(
        (t) =>
          `<tr><td>${t.txn_date}</td><td>${t.currency}</td><td>${DIR_LABEL(t.direction)}</td><td style="text-align:right">${t.direction === "IN" ? "+" : "-"}${fmt(t.amount, t.currency)}</td><td>${t.category ?? ""}</td><td>${t.counterparty ?? ""}</td><td>${t.description ?? ""}</td></tr>`
      )
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>자금일보</title>
<style>body{font-family:'Malgun Gothic',sans-serif;padding:24px;color:#1e293b}h2{margin:0 0 4px}p{margin:0 0 16px;color:#64748b;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:20px}th,td{border:1px solid #cbd5e1;padding:5px 8px}th{background:#f1f5f9;text-align:left}</style></head><body>
<h2>${companyName} 자금일보</h2><p>기간: ${start} ~ ${end}</p>
<h3 style="font-size:13px">통화별 요약</h3>
<table><thead><tr><th>통화</th><th style="text-align:right">입금</th><th style="text-align:right">출금</th><th style="text-align:right">잔액(기간)</th></tr></thead><tbody>${summary}</tbody></table>
<h3 style="font-size:13px">입출금 내역</h3>
<table><thead><tr><th>일자</th><th>통화</th><th>구분</th><th style="text-align:right">금액</th><th>항목</th><th>거래처/지갑</th><th>메모</th></tr></thead><tbody>${body || '<tr><td colspan="7" style="text-align:center;color:#94a3b8">내역 없음</td></tr>'}</tbody></table>
</body></html>`;
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  // 입력 폼
  const [form, setForm] = useState({
    txn_date: today(),
    currency: "KRW" as Currency,
    direction: "IN" as Direction,
    amount: "",
    category: "",
    counterparty: "",
    description: "",
  });
  const [error, setError] = useState("");

  if (selectedDbId == null) {
    return (
      <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>
    );
  }

  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const formDecimals = currencyDecimals(currencies, form.currency);
  const onFormCurrency = (code: string) =>
    setForm((p) => ({ ...p, currency: code, amount: sanitizeAmount(p.amount, currencyDecimals(currencies, code)) }));
  const balOf = (c: string) => balances.find((b) => b.currency === c)?.balance ?? "0";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const amt = Number(form.amount);
    if (!amt || amt <= 0) return setError("금액을 입력하세요.");
    try {
      await create.mutateAsync({
        company_id: selectedDbId!,
        txn_date: form.txn_date,
        currency: form.currency,
        direction: form.direction,
        amount: amt,
        category: form.category.trim() || undefined,
        counterparty: form.counterparty.trim() || undefined,
        description: form.description.trim() || undefined,
      });
      setForm((p) => ({ ...p, amount: "", counterparty: "", description: "" }));
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg ?? "등록 중 오류가 발생했습니다.");
    }
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-slate-800">{companyName} · 자금일보</h2>
      </div>

      <GuideBox
        storageKey="fund"
        title="통장 거래내역 준비·업로드 안내"
        steps={[
          "'계좌 관리'에서 통장별(예: 국민 일반, 국민 외화)로 계좌를 먼저 등록하세요. 계좌마다 통화가 다릅니다.",
          "은행에서 받은 거래내역 엑셀을 상단 '계좌 선택' 후 '엑셀 가져오기'로 올리면 그 계좌·통화로 적재됩니다.",
          "같은 파일을 다시 올려도 중복은 자동 제외되며, 항목(분류)은 거래처 이력으로 자동 지정됩니다.",
        ]}
        note={
          <>
            <b>인식 컬럼</b>: 일자 · 통화 · 입금/출금 또는 금액(+구분) · 거래처 · 메모.
            <b>국민은행 외화계좌</b>처럼 .xls 인데 실제로는 웹표(HTML)인 파일도 그대로 인식합니다.
            계좌를 선택하면 그 계좌의 통화로 고정되고, 계좌에 연결한 은행양식으로 열을 매핑합니다.
          </>
        }
      />

      {/* 통화별 잔액 (입금·출금 합계 포함) */}
      <div className="flex items-center justify-between">
        <div className="text-[12px] text-slate-400">통화별 잔액</div>
        <button
          onClick={() => setShowCurModal(true)}
          className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-50"
          title="외화·코인 등 화폐 단위를 추가하면 탭도 자동으로 추가됩니다"
        >
          + 화폐 등록
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {currencies.map((c) => {
          const b = balances.find((x) => x.currency === c.code);
          return (
            <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-[12px] text-slate-400">{c.label} ({c.code}) 잔액</div>
              <div className="mt-1 text-xl font-bold text-slate-800">
                {c.symbol ?? ""} {fmt(balOf(c.code), c.code)}
              </div>
              <div className="mt-2 flex gap-4 text-[11px]">
                <span className="text-green-600">입금 {fmt(b?.in_total ?? 0, c.code)}</span>
                <span className="text-red-500">출금 {fmt(b?.out_total ?? 0, c.code)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 계좌별 잔액 — 같은 통화라도 계좌별로 분리 집계 */}
      {acctBalances.length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-2">
            <button
              onClick={toggleAcct}
              className="flex items-center gap-1 text-[12px] font-medium text-slate-600 hover:text-slate-800"
              title={acctOpen ? "계좌별 잔액 접기" : "계좌별 잔액 펼치기"}
            >
              <span className={`inline-block text-[10px] text-slate-400 transition-transform ${acctOpen ? "rotate-90" : ""}`}>▶</span>
              계좌별 잔액
              <span className="text-[11px] font-normal text-slate-400">({acctBalances.length})</span>
            </button>
            <button onClick={() => setShowAcctModal(true)} className="text-[11px] text-sky-600 hover:text-sky-700">+ 계좌 관리</button>
          </div>
          {acctOpen && (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {acctBalances.map((a) => (
                <div key={a.account_id ?? "none"} className={`rounded-md border p-2.5 ${a.account_id == null ? "border-dashed border-slate-200 bg-slate-50/50" : "border-slate-200 bg-white"}`}>
                  <div className="truncate text-[12px] font-medium text-slate-700" title={a.name}>
                    {a.name}{a.currency ? <span className="ml-1 text-[10px] text-slate-400">{a.currency}</span> : null}
                  </div>
                  <div className="mt-0.5 text-[15px] font-bold tabular-nums text-slate-800">{fmt(a.balance, a.currency || "KRW")}</div>
                  <div className="mt-1 flex gap-3 text-[10px]">
                    <span className="text-green-600">입 {fmt(a.in_total, a.currency || "KRW")}</span>
                    <span className="text-red-500">출 {fmt(a.out_total, a.currency || "KRW")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 통화별 탭 (잔액 아래) — 내역을 통화별로 필터 */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {[{ code: "ALL", label: "전체" }, ...currencies.map((c) => ({ code: c.code, label: c.label }))].map((t) => (
          <button
            key={t.code}
            onClick={() => setFilter(t.code as Currency | "ALL")}
            className={`-mb-px rounded-t-md border-b-2 px-3 py-1.5 text-[13px] ${
              filter === t.code
                ? "border-indigo-600 font-medium text-indigo-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 기간검색(입출금일) + 출력 (통화 탭 아래) */}
      <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
        {/* 기간검색(입출금일 범위) + 출력·엑셀 */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-medium text-slate-600">기간검색</span>
          <input
            type="date"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1 text-[12px]"
          />
          <span className="text-[12px] text-slate-400">~</span>
          <input
            type="date"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1 text-[12px]"
          />
          <span className="mx-1 h-5 w-px self-center bg-slate-200" />
          <span className="text-[12px] font-medium text-slate-600">작성일</span>
          <input
            type="date"
            value={reportWrittenDate}
            onChange={(e) => setReportWrittenDate(e.target.value)}
            className="rounded-md border border-slate-300 px-2 py-1 text-[12px]"
            title="자금일보 출력물에 표기할 작성일(기본: 오늘). 귀속일은 각 조회일자+1일로 자동 표기됩니다."
          />
          <button onClick={printFundReport} disabled={printing} className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1 text-[12px] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50" title="조회한 기간 자금일보를 팝업으로 출력(작성일 표기 포함)">{printing ? "여는 중..." : "🖨️ 자금일보 인쇄"}</button>
          <button onClick={downloadFundXlsx} className="rounded-md border border-emerald-300 bg-white px-3 py-1 text-[12px] text-emerald-700 hover:bg-emerald-50" title="조회한 기간 자금일보를 엑셀로 다운로드">자금일보 엑셀저장</button>
        </div>
        {/* 버튼 영역 (검색과 구분) */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
          <button onClick={exportCsv} className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-50">내보내기</button>
          <button onClick={printReport} className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-[12px] text-indigo-700 hover:bg-indigo-100">인쇄</button>
          <span className="mx-1 h-5 w-px self-center bg-slate-200" />
          {/* 항목 · 분류 */}
          <button onClick={() => setShowCatModal(true)} className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-[12px] text-indigo-700 hover:bg-indigo-100">항목 관리</button>
          <button onClick={runAutoCategorize} disabled={autoCat.isPending} className="rounded-md border border-slate-300 px-3 py-1 text-[12px] text-slate-600 hover:bg-slate-50 disabled:opacity-50" title="미분류 거래를 같은 거래처의 이전 항목으로 자동 분류">{autoCat.isPending ? "분류 중..." : "거래처 자동분류"}</button>
          <span className="mx-1 h-5 w-px self-center bg-slate-200" />
          {/* 계좌 */}
          <button onClick={() => setShowAcctModal(true)} className="rounded-md border border-sky-300 bg-sky-50 px-3 py-1 text-[12px] text-sky-700 hover:bg-sky-100">계좌 관리</button>
          {/* 가져오기 */}
          <select value={importAccountId} onChange={(e) => setImportAccountId(e.target.value === "" ? "" : Number(e.target.value))} title="가져올 대상 계좌 선택. 선택 시 그 계좌 통화·양식으로 적재됩니다." className="rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600">
            <option value="">계좌 미지정</option>
            {accounts.map((a) => (<option key={a.id} value={a.id}>{a.name} ({a.currency})</option>))}
          </select>
          <select value={bankFormatId} onChange={(e) => setBankFormatId(e.target.value === "" ? "" : Number(e.target.value))} title="가져올 은행 양식 선택(계좌에 양식이 연결돼 있으면 생략 가능)" className="rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600">
            <option value="">은행 자동 인식</option>
            {bankFormats.map((f) => (<option key={f.id} value={f.id}>{f.bank_name} ({f.default_currency})</option>))}
          </select>
          <select value={dedupeMode} onChange={(e) => setDedupeMode(e.target.value as "full" | "loose")} title="중복 판정 기준" className="rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600">
            <option value="full">중복기준: 전체 항목</option>
            <option value="loose">중복기준: 일자·금액·구분</option>
          </select>
          <button onClick={() => fileRef.current?.click()} disabled={importFund.isPending} className="rounded-md border border-green-300 bg-green-50 px-3 py-1 text-[12px] text-green-700 hover:bg-green-100 disabled:opacity-50">{importFund.isPending ? "가져오는 중..." : "엑셀 가져오기"}</button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={(e) => handleImport(e.target.files?.[0])} />
          <button onClick={() => setShowRegisterModal(true)} className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-[12px] font-medium text-indigo-700 hover:bg-indigo-100">＋ 직접등록</button>
        </div>
      </div>

      {showRegisterModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div className="w-full max-w-5xl rounded-xl bg-white p-6 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="text-[15px] font-semibold text-slate-800">입출금 등록</div>
            <button onClick={() => setShowRegisterModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
          </div>
          <form onSubmit={submit}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-8">
          <div>
            <label className="block text-[11px] text-slate-500">일자</label>
            <input
              type="date"
              value={form.txn_date}
              onChange={(e) => set("txn_date", e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">통화</label>
            <select
              value={form.currency}
              onChange={(e) => onFormCurrency(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            >
              {currencies.map((c) => (
                <option key={c.id} value={c.code}>{c.label} ({c.code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">구분</label>
            <div className="mt-1 flex gap-1">
              <button
                type="button"
                onClick={() => set("direction", "IN")}
                className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] font-medium ${
                  form.direction === "IN"
                    ? "border-green-500 bg-green-50 text-green-700"
                    : "border-slate-300 text-slate-500 hover:bg-slate-50"
                }`}
              >
                입금
              </button>
              <button
                type="button"
                onClick={() => set("direction", "OUT")}
                className={`flex-1 rounded-md border px-2 py-1.5 text-[13px] font-medium ${
                  form.direction === "OUT"
                    ? "border-red-500 bg-red-50 text-red-600"
                    : "border-slate-300 text-slate-500 hover:bg-slate-50"
                }`}
              >
                출금
              </button>
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">금액</label>
            <input
              inputMode="decimal"
              value={formatAmount(form.amount, formDecimals)}
              onChange={(e) => set("amount", sanitizeAmount(e.target.value, formDecimals))}
              placeholder="0"
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">항목</label>
            {formCustomCat ? (
              <input
                value={form.category}
                onChange={(e) => set("category", e.target.value)}
                placeholder="직접 입력"
                onBlur={() => { if (!form.category.trim()) setFormCustomCat(false); }}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
                autoFocus
              />
            ) : (
              <div className="mt-1">
                <CategorySelect
                  value={categories.some((c) => c.name === form.category) ? form.category : ""}
                  categories={categories}
                  onChange={(v) => set("category", v)}
                  onCustom={() => { setFormCustomCat(true); set("category", ""); }}
                  className="border-slate-300 px-2 py-1.5 text-[13px]"
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">거래처/지갑</label>
            <input
              value={form.counterparty}
              onChange={(e) => set("counterparty", e.target.value)}
              placeholder="(선택)"
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500">메모</label>
            <input
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="(선택)"
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={create.isPending}
              className="h-[76px] w-full rounded-md bg-indigo-600 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {create.isPending ? "등록 중..." : "등록"}
            </button>
          </div>
        </div>
        {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}
          </form>
        </div>
      </div>
      )}

      {/* 조회기간 요약 (입출금일 기준) — 기간 입출금 총액·기말잔액 */}
      {periodSummary && Object.keys(periodSummary.currencies).length > 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="mb-2 text-[12px] font-medium text-slate-600">
            조회기간 요약 <span className="text-[11px] text-slate-400">({start} ~ {end})</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(periodSummary.currencies).map(([cur, s]) => (
              <div key={cur} className="rounded-md border border-slate-100 bg-slate-50/60 p-2.5 text-[12px]">
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-medium text-slate-700">{cur}</span>
                  <span className="text-[11px] text-slate-400">전기이월 {fmt(s.opening, cur)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
                  <span className="text-green-600">입금 {fmt(s.in_total, cur)}</span>
                  <span className="text-red-500">출금 {fmt(s.out_total, cur)}</span>
                  <span className={s.net >= 0 ? "text-slate-600" : "text-red-600"}>순 {s.net >= 0 ? "+" : ""}{fmt(s.net, cur)}</span>
                  <span className="ml-auto font-semibold text-slate-800">기말잔액 {fmt(s.closing, cur)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 내역 */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="text-[13px] font-medium text-slate-700">입출금 내역</div>
            <span className="flex items-center gap-1 text-[11px] text-slate-400">
              <span className="inline-block h-2.5 w-2.5 rounded border border-slate-200 bg-white" /> 기본값
              <span className="ml-2 inline-block h-2.5 w-2.5 rounded border border-emerald-300 bg-emerald-50" /> 거래처 자동분류
              <span className="ml-2 inline-block h-2.5 w-2.5 rounded border border-indigo-300 bg-indigo-50" /> 직접 수정
            </span>
          </div>
          <span className="text-[11px] text-slate-400">
            {filter === "ALL" ? "전체 통화" : `${currencies.find((c) => c.code === filter)?.label ?? filter} 내역`}
          </span>
        </div>
        {isLoading && totalCount === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : totalCount === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">내역이 없습니다.</div>
        ) : (
          <>
          {/* 페이지 컨트롤 (상단 고정 — 하단은 대화창/패널에 가릴 수 있어 위로 배치) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 text-[12px] text-slate-500">
            <div className="flex items-center gap-2">
              <span>페이지당</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="rounded-md border border-slate-300 px-2 py-1 text-[12px]"
              >
                {[20, 30, 50].map((n) => <option key={n} value={n}>{n}개</option>)}
              </select>
              <span className="text-slate-400">· 총 {totalCount.toLocaleString()}건</span>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-[12px] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  이전
                </button>
                <span className="tabular-nums">{safePage} / {totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="rounded-md border border-slate-300 px-2.5 py-1 text-[12px] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  다음
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center justify-end px-3 pt-1">
            <button onClick={resetColW} className="text-[11px] text-slate-400 hover:text-indigo-600" title="열 너비를 기본값으로">열 너비 초기화</button>
          </div>
          <div className="thin-scroll overflow-x-auto">
            <table className="table-fixed text-[13px]" style={{ width: COLS.reduce((s, c) => s + cw(c.id), 0) }}>
              <colgroup>
                {COLS.map((c) => <col key={c.id} style={{ width: cw(c.id) }} />)}
              </colgroup>
              <thead className="select-none bg-slate-50 text-left text-[12px] text-slate-500">
                <tr>
                  {COLS.map((c) => (
                    <th key={c.id} className={`relative px-4 py-2 font-medium ${c.right ? "text-right" : ""}`}>
                      {c.label}
                      <span
                        onMouseDown={(e) => startResize(e, c.id)}
                        className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-indigo-300"
                        title="드래그하여 열 너비 조절"
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageTxns.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setEditTxn(t)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-4 py-2 text-slate-600">
                      {t.txn_date}
                      {t.txn_time && <span className="ml-1 text-[11px] text-slate-400">{t.txn_time.slice(0, 5)}</span>}
                      {t.accrual_date && t.accrual_date !== t.txn_date && (
                        <span className="block text-[10px] text-indigo-500" title="귀속일">귀속 {t.accrual_date}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-slate-500">{t.currency}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          t.direction === "IN" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {t.direction === "IN" ? "입금" : "출금"}
                      </span>
                    </td>
                    <td className={`px-4 py-2 text-right font-medium ${t.direction === "IN" ? "text-green-700" : "text-red-600"}`}>
                      {t.direction === "IN" ? "+" : "-"}{fmt(t.amount, t.currency)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-slate-700" title="누적 잔액(귀속일 순, 전기이월 반영)">
                      {balanceById[t.id] != null ? fmt(balanceById[t.id], t.currency) : ""}
                    </td>
                    <td className="px-4 py-2">
                      <div onClick={(e) => e.stopPropagation()}>
                        <CategorySelect
                          value={t.category ?? ""}
                          categories={categories}
                          onChange={(v) => setRowCategory(t, v)}
                          onCustom={() => setRowCategory(t, "__custom__")}
                          title={catCellStyle(t).title}
                          className={`px-1.5 py-1 text-[12px] ${catCellStyle(t).cls}`}
                        />
                      </div>
                    </td>
                    <td className="truncate px-4 py-2 text-slate-600" title={t.counterparty ?? ""}>
                      {t.counterparty ?? "-"}
                      {(t.tags ?? []).includes("정기결제") && (
                        <span className="ml-1 rounded bg-indigo-50 px-1 py-0.5 text-[10px] text-indigo-600">정기</span>
                      )}
                      {t.matched_card_id != null && (
                        <span
                          className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] text-emerald-600"
                          title="카드 승인내역과 매칭됨 · 비용 분개는 카드내역 기준(이중계상 방지)"
                        >
                          카드매칭
                        </span>
                      )}
                    </td>
                    <td className="truncate px-4 py-2 text-slate-500" title={t.description ?? ""}>{t.description ?? "-"}</td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={(e) => { e.stopPropagation(); setEditTxn(t); }}
                          className="text-[12px] text-indigo-600 hover:underline"
                        >
                          수정
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm("이 내역을 삭제하시겠습니까?")) del.mutate(t.id);
                          }}
                          className="text-[12px] text-red-500 hover:underline"
                        >
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <FundEditModal txn={editTxn} onClose={() => setEditTxn(null)} />
      {showCatModal && (
        <FundCategoryModal companyId={selectedDbId} onClose={() => setShowCatModal(false)} />
      )}
      {showCurModal && (
        <FundCurrencyModal companyId={selectedDbId} onClose={() => setShowCurModal(false)} />
      )}
      {showAcctModal && (
        <FundAccountModal companyId={selectedDbId} onClose={() => setShowAcctModal(false)} />
      )}
    </div>
  );
}
