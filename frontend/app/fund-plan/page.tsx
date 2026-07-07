"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Legend,
} from "recharts";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useBudgetPlans, useActualsPlan, useImportBudget, useCreatePlan, useUpdatePlan, useDeletePlan,
  useUpdateLine, useCreateLine, useDeleteLine,
  type BudgetPlan, type BudgetLine,
} from "@/lib/hooks/useBudgetPlan";
import type { FundCurrency } from "@/lib/hooks/useFundCurrencies";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { formatAmount, sanitizeAmount } from "@/lib/amount";

const won = (n: number) => Math.round(Number(n) || 0).toLocaleString("ko-KR");
const moLabel = (p: string) => { const [y, m] = p.split("-"); return `${y.slice(2)}.${Number(m)}`; };

// 실적(읽기전용) 뷰에 사용자가 직접 추가하는 수기 항목
type ManualLine = BudgetLine & { __manual?: boolean };
const alignLen = (arr: number[], n: number): number[] => {
  const a = (arr ?? []).slice(0, n);
  while (a.length < n) a.push(0);
  return a;
};

function Card({ label, value, sub, accent = "slate" }: { label: string; value: string; sub?: string; accent?: string }) {
  const color: Record<string, string> = { slate: "text-slate-800", indigo: "text-indigo-700", green: "text-green-600", red: "text-red-600", amber: "text-amber-600" };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="text-[12px] text-slate-400">{label}</div>
      <div className={`mt-1 text-lg font-bold ${color[accent] ?? color.slate}`}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-slate-400">{sub}</div>}
    </div>
  );
}

export default function FundPlanPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const { data: dbPlans = [] } = useBudgetPlans(selectedDbId);
  const { data: currencies = [] } = useFundCurrencies(selectedDbId);
  const [actualCur, setActualCur] = useState("KRW");
  const { data: actuals } = useActualsPlan(selectedDbId, actualCur);
  const plans: BudgetPlan[] = useMemo(
    () => (actuals ? [actuals, ...dbPlans] : dbPlans),
    [actuals, dbPlans]
  );
  const importBudget = useImportBudget();
  const updatePlan = useUpdatePlan();
  const deletePlan = useDeletePlan();
  const updateLine = useUpdateLine();
  const createLine = useCreateLine();
  const deleteLine = useDeleteLine();
  const fileRef = useRef<HTMLInputElement>(null);

  const [activeId, setActiveId] = useState<number | null>(null);
  const [activeYear, setActiveYear] = useState<string>("");
  const [amts, setAmts] = useState<Record<number, number[]>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({}); // 대분류 펼침(기본 접힘)
  const toggleCat = (c: string) => setExpanded((p) => ({ ...p, [c]: !p[c] }));
  const [showOrder, setShowOrder] = useState(false); // 분류 순서 편집 팝업
  const [showNew, setShowNew] = useState(false); // 새 운용안(양식) 만들기 팝업
  const [showEdit, setShowEdit] = useState(false); // 현재 운용안 수정(이름·통화·이월) 팝업
  // 실적(읽기전용)은 서버 저장이 안 되므로 순서를 localStorage 에 보관
  const actualsOrderKey = `budget-catorder-${selectedDbId}-actuals-${actualCur}`;
  const [actualsOrder, setActualsOrder] = useState<string[]>([]);
  useEffect(() => {
    try { setActualsOrder(JSON.parse(localStorage.getItem(actualsOrderKey) || "[]")); }
    catch { setActualsOrder([]); }
  }, [actualsOrderKey]);
  // 실적 뷰 수기 항목(브라우저 저장) — 자동집계 표에 사용자가 항목을 추가/편집
  const manualKey = `budget-manual-${selectedDbId}-${actualCur}`;
  const [manualLines, setManualLines] = useState<ManualLine[]>([]);
  useEffect(() => {
    try { const raw = JSON.parse(localStorage.getItem(manualKey) || "[]"); setManualLines(Array.isArray(raw) ? raw : []); }
    catch { setManualLines([]); }
  }, [manualKey]);
  function persistManual(next: ManualLine[]) {
    setManualLines(next);
    try { localStorage.setItem(manualKey, JSON.stringify(next)); } catch { /* noop */ }
  }
  function updateManual(id: number, patch: Partial<ManualLine>) {
    persistManual(manualLines.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }
  function removeManual(id: number) {
    persistManual(manualLines.filter((m) => m.id !== id));
  }
  // 실적 뷰의 "예산 미리보기"(미래 달 예상치) — 실제 거래가 없는 자동집계 라인에 임시로 채우는 값(브라우저 저장)
  const projKey = `budget-proj-${selectedDbId}-${actualCur}`;
  const [projOverrides, setProjOverrides] = useState<Record<string, number[]>>({});
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(projKey) || "{}");
      setProjOverrides(raw && typeof raw === "object" ? raw : {});
    } catch { setProjOverrides({}); }
  }, [projKey]);
  function persistProjOverrides(next: Record<string, number[]>) {
    setProjOverrides(next);
    try { localStorage.setItem(projKey, JSON.stringify(next)); } catch { /* noop */ }
  }
  const [projDraft, setProjDraft] = useState<Record<string, number>>({});
  function lineKey(ln: BudgetLine) { return `${ln.category ?? ""}||${ln.item ?? ""}`; }
  // 실적 뷰 자동집계 라인의 내용·메모 오버라이드(브라우저 저장) — 항목명은 자금일보 기준 유지(잠금), 내용·메모는 자유 메모 가능
  const textKey = `budget-text-${selectedDbId}-${actualCur}`;
  const [textOverrides, setTextOverrides] = useState<Record<string, { content?: string; memo?: string }>>({});
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(textKey) || "{}");
      setTextOverrides(raw && typeof raw === "object" ? raw : {});
    } catch { setTextOverrides({}); }
  }, [textKey]);
  function persistTextOverrides(next: Record<string, { content?: string; memo?: string }>) {
    setTextOverrides(next);
    try { localStorage.setItem(textKey, JSON.stringify(next)); } catch { /* noop */ }
  }

  const plan: BudgetPlan | undefined = useMemo(
    () => plans.find((p) => p.id === activeId) ?? plans[0],
    [plans, activeId]
  );
  const years = useMemo(() => Array.from(new Set((plan?.periods ?? []).map((p) => p.slice(0, 4)))), [plan]);

  // 플랜 변경 시 편집 버퍼·연도 초기화
  useEffect(() => {
    if (!plan) return;
    const m: Record<number, number[]> = {};
    for (const ln of plan.lines) m[ln.id] = [...ln.amounts];
    setAmts(m);
    setActiveYear((y) => (years.includes(y) ? y : years[0] ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, plan?.lines.length, plan?.periods.length]);

  const periods = plan?.periods ?? [];
  const readonly = !plan || plan.id === 0; // 자금일보 실적은 읽기전용
  // 실적 뷰에서 실제 거래가 있는 마지막 달(그 이후는 예산 미리보기용 빈 달)
  const actualThroughIdx = readonly && actuals?.actual_through ? periods.indexOf(actuals.actual_through) : -1;

  // 반복(정기) 결제 자동 예상치 채우기 — 실제월에 2개월 이상 나타난 자동집계 라인만, 아직 손대지 않은 라인에 한해 1회 자동 채움
  useEffect(() => {
    if (!readonly || actualThroughIdx < 0 || actualThroughIdx >= periods.length - 1) return;
    const lines = plan?.lines ?? [];
    if (!lines.length) return;
    let changed = false;
    const next = { ...projOverrides };
    for (const ln of lines) {
      const k = `${ln.category ?? ""}||${ln.item ?? ""}`;
      if (k in next) continue; // 이미 자동/수동으로 채워짐 — 다시 덮어쓰지 않음
      let nonZeroMonths = 0;
      let lastVal = 0;
      for (let i = 0; i <= actualThroughIdx; i++) {
        if (ln.amounts[i]) { nonZeroMonths += 1; lastVal = ln.amounts[i]; }
      }
      if (nonZeroMonths < 2 || !lastVal) continue; // 2개월 미만 등장 = 정기결제로 보지 않음(일회성 지출 보호)
      next[k] = periods.map((_, i) => (i > actualThroughIdx ? lastVal : 0));
      changed = true;
    }
    if (changed) persistProjOverrides(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, plan?.lines.length, actualThroughIdx, periods.length]);

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  const dec = plan && plan.currency !== "KRW" ? 2 : 0;
  const unit = plan?.currency === "KRW" ? "원" : (plan?.currency ?? "");
  const yearIdx = periods.map((p, i) => (p.startsWith(activeYear) ? i : -1)).filter((i) => i >= 0);
  // 실적 뷰: 자동집계 라인 + 사용자 수기 라인 병합. 수기 라인은 항상 편집 가능.
  const manualView: ManualLine[] = readonly
    ? manualLines.map((m) => ({ ...m, __manual: true, amounts: alignLen(m.amounts, periods.length) }))
    : [];
  const allLines: BudgetLine[] = [...(plan?.lines ?? []), ...manualView];
  const isEditable = (ln: BudgetLine) => !readonly || (ln as ManualLine).__manual === true;
  const isProjected = (i: number) => readonly && actualThroughIdx >= 0 && i > actualThroughIdx;
  const la = (ln: BudgetLine, i: number) => {
    const isMan = (ln as ManualLine).__manual === true;
    if (readonly && !isMan && isProjected(i)) {
      const k = `${lineKey(ln)}|${i}`;
      if (projDraft[k] != null) return projDraft[k];
      return projOverrides[lineKey(ln)]?.[i] ?? ln.amounts[i] ?? 0;
    }
    return isEditable(ln) ? (amts[ln.id]?.[i] ?? ln.amounts[i] ?? 0) : (ln.amounts[i] ?? 0);
  };

  // 계산: 월별 입금/사용/잔액
  const carry = Number(plan?.carryover ?? 0);
  const income = periods.map((_, i) => allLines.filter((l) => l.kind === "INCOME").reduce((s, l) => s + la(l, i), 0));
  const expense = periods.map((_, i) => allLines.filter((l) => l.kind === "EXPENSE").reduce((s, l) => s + la(l, i), 0));
  const balance: number[] = [];
  periods.forEach((_, i) => { balance[i] = (i === 0 ? carry : balance[i - 1]) + income[i] - expense[i]; });
  const totalIncome = income.reduce((a, b) => a + b, 0);
  const totalExpense = expense.reduce((a, b) => a + b, 0);
  const ending = carry + totalIncome - totalExpense;
  const fx = Number(plan?.fx_rate ?? 0);

  // 향후 예상: 마지막 기간 다음 달 ~ 올해 12월까지 평균 순증감으로 연장
  const curYear = new Date().getFullYear();
  const lastIdx = periods.length - 1;
  const activeIdx = periods.map((_, i) => (income[i] || expense[i] ? i : -1)).filter((i) => i >= 0);
  const avgNet = activeIdx.length ? activeIdx.reduce((s, i) => s + (income[i] - expense[i]), 0) / activeIdx.length : 0;
  const futures: { ym: string; bal: number }[] = [];
  if (periods.length) {
    const parts = periods[lastIdx].split("-").map(Number);
    let ly = parts[0], lm = parts[1];
    let bal = balance[lastIdx] ?? carry;
    let t = ly * 12 + lm;
    const target = curYear * 12 + 12;
    while (t < target) {
      t += 1; lm += 1; if (lm > 12) { lm = 1; ly += 1; }
      bal += avgNet;
      futures.push({ ym: `${ly}-${String(lm).padStart(2, "0")}`, bal });
    }
  }
  const chartData = [
    ...periods.map((p, i) => ({ ym: moLabel(p), actual: Math.round(balance[i]), proj: i === lastIdx ? Math.round(balance[i]) : null as number | null })),
    ...futures.map((f) => ({ ym: moLabel(f.ym), actual: null as number | null, proj: Math.round(f.bal) })),
  ];

  // 분류(EXPENSE) — 사용자가 지정한 순서(category_order) 우선
  const expenseLines = allLines.filter((l) => l.kind === "EXPENSE");
  const incomeLines = allLines.filter((l) => l.kind === "INCOME");
  const baseCats: string[] = [];
  for (const l of expenseLines) { const c = l.category || "기타"; if (!baseCats.includes(c)) baseCats.push(c); }
  const order = readonly ? actualsOrder : (plan?.category_order ?? []);
  const cats = [
    ...order.filter((c) => baseCats.includes(c)),
    ...baseCats.filter((c) => !order.includes(c)),
  ];

  function saveOrder(newOrder: string[]) {
    if (readonly) {
      localStorage.setItem(actualsOrderKey, JSON.stringify(newOrder));
      setActualsOrder(newOrder);
    } else if (plan) {
      updatePlan.mutate({ id: plan.id, patch: { category_order: newOrder } });
    }
  }

  // 분류별 총합(전체 기간) — 예산 미리보기(예상치)도 반영
  const catTotals = cats.map((cat) => ({
    cat,
    total: expenseLines
      .filter((l) => (l.category || "기타") === cat)
      .reduce((s, l) => s + periods.reduce((ss, _p, i) => ss + la(l, i), 0), 0),
  }));
  const maxCatTotal = Math.max(1, ...catTotals.map((c) => c.total));

  function setCell(ln: BudgetLine, gi: number, raw: string) {
    const v = Number(sanitizeAmount(raw, dec) || 0);
    setAmts((prev) => {
      const arr = [...(prev[ln.id] ?? ln.amounts)];
      arr[gi] = v;
      return { ...prev, [ln.id]: arr };
    });
  }
  function saveCell(ln: BudgetLine) {
    const arr = amts[ln.id];
    if (!arr || JSON.stringify(arr) === JSON.stringify(ln.amounts)) return;
    if ((ln as ManualLine).__manual) updateManual(ln.id, { amounts: arr });
    else updateLine.mutate({ id: ln.id, patch: { amounts: arr } });
  }
  // 실적 뷰 예상치(미래 달) 입력 — 자동집계 라인 자체는 서버에 없으므로 브라우저에 저장
  function setProjCell(ln: BudgetLine, gi: number, raw: string) {
    const v = Number(sanitizeAmount(raw, dec) || 0);
    setProjDraft((prev) => ({ ...prev, [`${lineKey(ln)}|${gi}`]: v }));
  }
  function saveProjCell(ln: BudgetLine, gi: number) {
    const k = lineKey(ln);
    const draftKey = `${k}|${gi}`;
    const v = projDraft[draftKey];
    if (v == null) return;
    const cur = projOverrides[k] ?? periods.map(() => 0);
    if (cur[gi] === v) return;
    persistProjOverrides({ ...projOverrides, [k]: cur.map((x, idx) => (idx === gi ? v : x)) });
  }
  // 마지막 실제월(0이 아닌 값 중 최근) 금액을 12월까지 예상치로 채우기
  function fillProjected(ln: BudgetLine) {
    if (actualThroughIdx < 0) return;
    let baseVal = 0;
    for (let i = actualThroughIdx; i >= 0; i--) {
      if (ln.amounts[i]) { baseVal = ln.amounts[i]; break; }
    }
    const k = lineKey(ln);
    const cur = projOverrides[k] ?? periods.map(() => 0);
    const next = cur.map((v, idx) => (idx > actualThroughIdx ? baseVal : v));
    persistProjOverrides({ ...projOverrides, [k]: next });
  }
  // 항목/내용/메모 편집 저장(수기 라인은 localStorage, 일반 라인은 서버, 실적 뷰 자동라인의 내용·메모는 브라우저에 별도 저장)
  function saveField(ln: BudgetLine, field: "item" | "content" | "memo", value: string) {
    if ((ln as ManualLine).__manual) { updateManual(ln.id, { [field]: value }); return; }
    if (readonly && (field === "content" || field === "memo")) {
      const k = lineKey(ln);
      const cur = textOverrides[k] ?? {};
      if ((cur[field] ?? ln[field] ?? "") === value) return;
      persistTextOverrides({ ...textOverrides, [k]: { ...cur, [field]: value } });
      return;
    }
    if (value !== (ln[field] ?? "")) updateLine.mutate({ id: ln.id, patch: { [field]: value } });
  }
  // 실적 뷰 자동라인의 내용/메모 표시값(오버라이드 우선)
  function displayContent(ln: BudgetLine): string {
    if (readonly && !(ln as ManualLine).__manual) {
      const ov = textOverrides[lineKey(ln)]?.content;
      if (ov != null) return ov;
    }
    return ln.content ?? "";
  }
  function displayMemo(ln: BudgetLine): string {
    if (readonly && !(ln as ManualLine).__manual) {
      const ov = textOverrides[lineKey(ln)]?.memo;
      if (ov != null) return ov;
    }
    return ln.memo ?? "";
  }
  function newManualLine(category: string): ManualLine {
    return {
      id: -(Date.now() + manualLines.length), plan_id: 0, kind: "EXPENSE", category,
      item: "새 항목", content: null, memo: null, amounts: periods.map(() => 0), sort_order: 999, __manual: true,
    };
  }
  async function onImport(file: File | undefined) {
    if (!file) return;
    try { const r = await importBudget.mutateAsync({ companyId: selectedDbId!, file }); alert(`${r.plans}개 안을 가져왔습니다.`); }
    catch (e) { alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "가져오기 실패"); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }
  async function addLine(category: string) {
    if (readonly) { persistManual([...manualLines, newManualLine(category)]); return; }
    if (!plan) return;
    await createLine.mutateAsync({ planId: plan.id, line: { kind: "EXPENSE", category, item: "새 항목", amounts: periods.map(() => 0), sort_order: 999 } });
  }
  async function addCategory() {
    if (!plan) return;
    const name = prompt("새 분류(대분류) 이름을 입력하세요. 예: 인건비");
    if (!name || !name.trim()) return;
    const cat = name.trim();
    if (readonly) persistManual([...manualLines, { ...newManualLine(cat) }]);
    else await createLine.mutateAsync({ planId: plan.id, line: { kind: "EXPENSE", category: cat, item: "새 항목", amounts: periods.map(() => 0), sort_order: 999 } });
    setExpanded((p) => ({ ...p, [cat]: true }));
  }

  const numCell = (ln: BudgetLine) => yearIdx.map((gi) => {
    const isMan = (ln as ManualLine).__manual === true;
    const projected = isProjected(gi);
    // 실적 뷰의 일반(자동집계) 라인이 미래 달(예상치) 칸일 때만 별도 경로로 편집
    const isProjInput = readonly && !isMan && !isEditable(ln) && projected;
    const editableCell = isEditable(ln) || isProjInput;
    const val = la(ln, gi);
    return (
      <td key={gi} className="px-0.5 py-0.5">
        {!editableCell ? (
          <div className="px-1 py-1 text-right tabular-nums text-slate-600">{val ? formatAmount(String(val), dec) : ""}</div>
        ) : (
          <input
            value={val ? formatAmount(String(val), dec) : ""}
            onChange={(e) => (isProjInput ? setProjCell(ln, gi, e.target.value) : setCell(ln, gi, e.target.value))}
            onBlur={() => (isProjInput ? saveProjCell(ln, gi) : saveCell(ln))}
            placeholder="·"
            title={isProjInput ? "예산 미리보기 예상치(실제 거래 아님)" : undefined}
            className={`w-full rounded border px-1 py-1 text-right tabular-nums ${
              isProjInput
                ? "border-green-300 bg-green-50 text-green-700 hover:border-green-400 focus:border-green-500"
                : "border-transparent hover:border-slate-200 focus:border-indigo-400"
            }`}
          />
        )}
      </td>
    );
  });
  const colMinWidth = 104 + 120 + 130 + 110 + yearIdx.length * 84 + 96 + 32;

  return (
    <div className="space-y-4 pb-24">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">자금 운용안</h1>
          <p className="text-[12px] text-slate-500">{companyName} · 월별 예산 집행 계획</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowNew(true)} className="rounded-md bg-indigo-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-indigo-700">
            ＋ 새 운용안 만들기
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={importBudget.isPending} className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[13px] text-emerald-700 hover:bg-emerald-100 disabled:opacity-50">
            {importBudget.isPending ? "가져오는 중…" : "📑 엑셀 가져오기"}
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
      </div>

      {plans.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white py-16 text-center text-[13px] text-slate-400">
          등록된 자금 운용안이 없습니다.
          <div className="mt-3">
            <button onClick={() => setShowNew(true)} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] font-medium text-white hover:bg-indigo-700">＋ 새 운용안 만들기</button>
            <span className="mx-2 text-slate-300">또는</span>
            <b>엑셀 가져오기</b>로 운용안 엑셀을 업로드하세요.
          </div>
        </div>
      ) : !plan ? null : (
        <>
          {/* 플랜 탭 */}
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
            {plans.map((p) => (
              <button key={p.id} onClick={() => setActiveId(p.id)} className={`-mb-px border-b-2 px-3 py-1.5 text-[13px] ${p.id === plan.id ? "border-indigo-600 font-medium text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
                {p.name}{p.currency !== "KRW" ? ` (${p.currency})` : ""}
              </button>
            ))}
            {!readonly && (
              <div className="ml-auto flex items-center gap-2">
                <button onClick={() => setShowEdit(true)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600 hover:bg-slate-50">✏️ 수정</button>
                <button onClick={() => { if (confirm(`'${plan.name}' 안을 삭제할까요?`)) deletePlan.mutate(plan.id); }} className="rounded-md border border-rose-200 px-2 py-1 text-[12px] text-rose-600 hover:bg-rose-50">🗑 삭제</button>
              </div>
            )}
          </div>

          {/* 요약 카드 */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card label={`이월 (${unit})`} value={won(carry)} accent="slate" />
            <Card label="총 입금" value={won(totalIncome)} accent="green" />
            <Card label="총 사용" value={won(totalExpense)} sub={plan.currency !== "KRW" && fx ? `₩ ${won(totalExpense * fx)}` : undefined} accent="red" />
            <Card label="기말 예상잔액" value={won(ending)} accent={ending >= 0 ? "indigo" : "red"} />
          </div>

          {/* 잔액 추이 차트 */}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-2 text-[13px] font-medium text-slate-700">
              월별 잔액 추이 {futures.length > 0 && <span className="text-[11px] font-normal text-amber-600">· {curYear}년 12월까지 예상 연장(점선, 월평균 {won(avgNet)} 반영)</span>}
            </div>
            <div style={{ width: "100%", height: 220 }}>
              <ResponsiveContainer>
                <LineChart data={chartData} margin={{ left: 6, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="ym" tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 10000)}만`} tick={{ fontSize: 10 }} width={48} />
                  <Tooltip formatter={(v) => won(Number(v)) + " " + unit} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#ef4444" strokeDasharray="4 4" />
                  <Line dataKey="actual" name="잔액" stroke="#6366f1" strokeWidth={2} dot={false} connectNulls />
                  <Line dataKey="proj" name="향후 예상" stroke="#f59e0b" strokeWidth={2} strokeDasharray="5 4" dot={false} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 컨트롤: 이월·환율·연도 */}
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[12px]">
            {readonly ? (
              <>
                <span>이월 <b className="text-slate-700">{won(carry)}</b></span>
                <label className="flex items-center gap-1.5">통화
                  <select value={actualCur} onChange={(e) => setActualCur(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1">
                    {(currencies.length ? currencies.map((c) => c.code) : ["KRW"]).map((code) => <option key={code} value={code}>{code}</option>)}
                  </select>
                </label>
                <span className="rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700">자금일보 실거래 자동집계 (읽기전용)</span>
              </>
            ) : (
              <>
                <label className="flex items-center gap-1.5">이월
                  <input defaultValue={String(Math.round(carry))} onBlur={(e) => updatePlan.mutate({ id: plan.id, patch: { carryover: Number(sanitizeAmount(e.target.value, 0) || 0) } })} className="w-32 rounded-md border border-slate-300 px-2 py-1 text-right" />
                </label>
                {plan.currency !== "KRW" && (
                  <label className="flex items-center gap-1.5">환율(₩)
                    <input defaultValue={fx ? String(fx) : ""} onBlur={(e) => updatePlan.mutate({ id: plan.id, patch: { fx_rate: Number(e.target.value) || null } })} className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right" />
                  </label>
                )}
              </>
            )}
            {years.length > 1 && (
              <div className="ml-auto flex gap-0.5 rounded-md border border-slate-300 p-0.5">
                {years.map((y) => (
                  <button key={y} onClick={() => setActiveYear(y)} className={`rounded px-2 py-1 ${y === activeYear ? "bg-indigo-600 text-white" : "text-slate-500"}`}>{y}년</button>
                ))}
              </div>
            )}
          </div>

          {/* 전체 펼치기/접기 */}
          <div className="flex items-center gap-3 text-[12px] text-slate-500">
            <button onClick={() => setExpanded(Object.fromEntries(cats.map((c) => [c, true])))} className="hover:text-indigo-600">전체 펼치기</button>
            <span className="text-slate-300">|</span>
            <button onClick={() => setExpanded({})} className="hover:text-indigo-600">전체 접기</button>
            <button onClick={() => setShowOrder(true)} className="ml-2 rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600 hover:bg-slate-50">⠿ 분류 순서</button>
            <button onClick={addCategory} className="rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1 text-[12px] text-indigo-700 hover:bg-indigo-100">＋ 항목/분류 추가</button>
            <span className="ml-1 text-[11px] text-slate-400">
              분류명 클릭=펼치기/접기 · 단위 {unit}
              {readonly && <span className="ml-1 text-indigo-500">· 실적 뷰의 추가 항목은 &apos;수기&apos;로 이 브라우저에 저장됩니다</span>}
              {readonly && actualThroughIdx >= 0 && actualThroughIdx < periods.length - 1 && (
                <span className="ml-1 text-emerald-600">· 초록 칸=아직 실거래 없는 미래 달 예상치(임시, 연간 예산 미리보기용)</span>
              )}
            </span>
          </div>

          {/* 편집 표 */}
          <div className="thin-scroll overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full table-fixed text-[11px]" style={{ minWidth: colMinWidth }}>
              <colgroup>
                <col style={{ width: 104 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 130 }} />
                <col style={{ width: 110 }} />
                {yearIdx.map((gi) => <col key={gi} style={{ width: 84 }} />)}
                <col style={{ width: 96 }} />
                <col style={{ width: 32 }} />
              </colgroup>
              <thead className="bg-slate-100 text-slate-500">
                <tr className="h-9">
                  <th className="sticky left-0 z-10 bg-slate-100 px-2 text-left font-medium">분류</th>
                  <th className="px-2 text-left font-medium">항목</th>
                  <th className="px-2 text-left font-medium">내용</th>
                  <th className="px-2 text-left font-medium">메모</th>
                  {yearIdx.map((gi) => <th key={gi} className="px-1 text-right font-medium">{moLabel(periods[gi])}</th>)}
                  <th className="px-2 text-right font-medium">연 합계</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* 입금 */}
                {incomeLines.map((ln) => (
                  <tr key={ln.id} className="h-8 bg-green-50/50">
                    <td className="sticky left-0 z-10 bg-green-50/50 px-2 font-semibold text-green-700">입금</td>
                    <td className="truncate px-2" title={ln.item ?? ""}>{ln.item}</td>
                    <td className="truncate px-2 text-slate-400" title={displayContent(ln)}>
                      <input defaultValue={displayContent(ln)} onBlur={(e) => saveField(ln, "content", e.target.value)} className="w-full rounded border border-transparent px-1 py-1 hover:border-slate-200 focus:border-indigo-400" />
                    </td>
                    <td className="truncate px-2 text-slate-400" title={displayMemo(ln)}>
                      <input defaultValue={displayMemo(ln)} onBlur={(e) => saveField(ln, "memo", e.target.value)} className="w-full rounded border border-transparent px-1 py-1 hover:border-slate-200 focus:border-indigo-400" />
                    </td>
                    {numCell(ln)}
                    <td className="px-2 text-right font-semibold tabular-nums text-green-700">{won(yearIdx.reduce((s, gi) => s + la(ln, gi), 0))}</td>
                    <td className="text-center">
                      {readonly && actualThroughIdx >= 0 && actualThroughIdx < periods.length - 1 && (
                        <button onClick={() => fillProjected(ln)} title="마지막 실제월 금액을 12월까지 예상치로 채우기" className="text-[10px] text-green-600 hover:underline">▶채우기</button>
                      )}
                    </td>
                  </tr>
                ))}

                {/* 분류(접기/펼치기) */}
                {cats.map((cat) => {
                  const ls = expenseLines.filter((l) => (l.category || "기타") === cat);
                  const sub = yearIdx.map((gi) => ls.reduce((s, l) => s + la(l, gi), 0));
                  const isOpen = !!expanded[cat];
                  return (
                    <FragmentRows key={cat}>
                      {/* 분류 헤더(합계 + 순서변경) */}
                      <tr className="h-9 bg-slate-50 font-semibold text-slate-700">
                        <td className="sticky left-0 z-10 bg-slate-50 px-2">
                          <div className="flex items-center gap-1">
                            <button onClick={() => toggleCat(cat)} className="w-3 text-[9px] text-slate-400 hover:text-indigo-600" title={isOpen ? "접기" : "펼치기"}>{isOpen ? "▾" : "▸"}</button>
                            <button onClick={() => toggleCat(cat)} className="hover:text-indigo-600" title={isOpen ? "접기" : "펼치기"}>{cat}</button>
                          </div>
                        </td>
                        <td className="px-2 text-[10px] font-normal text-slate-400">{ls.length}개 항목</td>
                        <td colSpan={2} className="cursor-pointer" onClick={() => toggleCat(cat)} />
                        {sub.map((v, i) => <td key={i} className="px-1 text-right tabular-nums">{v ? won(v) : ""}</td>)}
                        <td className="px-2 text-right tabular-nums">{won(sub.reduce((a, b) => a + b, 0))}</td>
                        <td />
                      </tr>
                      {/* 상세(펼침 시) */}
                      {isOpen && ls.map((ln) => {
                        const editable = isEditable(ln);
                        const isMan = (ln as ManualLine).__manual === true;
                        return (
                        <tr key={ln.id} className={`h-8 hover:bg-indigo-50/40 ${isMan ? "bg-indigo-50/30" : ""}`}>
                          <td className="sticky left-0 z-10 bg-white" />
                          <td className="truncate px-2" title={ln.item ?? ""}>
                            {editable ? <input defaultValue={ln.item ?? ""} onBlur={(e) => saveField(ln, "item", e.target.value)} className="w-full rounded border border-transparent px-1 py-1 hover:border-slate-200 focus:border-indigo-400" /> : <span className="text-slate-700">{ln.item}</span>}
                            {isMan && <span className="ml-1 rounded bg-indigo-100 px-1 text-[9px] text-indigo-600">수기</span>}
                          </td>
                          <td className="truncate px-2 text-slate-600" title={displayContent(ln)}>
                            <input defaultValue={displayContent(ln)} onBlur={(e) => saveField(ln, "content", e.target.value)} className="w-full rounded border border-transparent px-1 py-1 hover:border-slate-200 focus:border-indigo-400" />
                          </td>
                          <td className="truncate px-2 text-slate-500" title={displayMemo(ln)}>
                            <input defaultValue={displayMemo(ln)} onBlur={(e) => saveField(ln, "memo", e.target.value)} className="w-full rounded border border-transparent px-1 py-1 hover:border-slate-200 focus:border-indigo-400" />
                          </td>
                          {numCell(ln)}
                          <td className="px-2 text-right tabular-nums text-slate-600">{won(yearIdx.reduce((s, gi) => s + la(ln, gi), 0))}</td>
                          <td className="text-center">
                            {editable ? (
                              <button onClick={() => { if (confirm("이 줄을 삭제할까요?")) { if (isMan) removeManual(ln.id); else deleteLine.mutate(ln.id); } }} className="text-slate-300 hover:text-rose-600">✕</button>
                            ) : (
                              readonly && !isMan && actualThroughIdx >= 0 && actualThroughIdx < periods.length - 1 && (
                                <button onClick={() => fillProjected(ln)} title="마지막 실제월 금액을 12월까지 예상치로 채우기" className="text-[10px] text-green-600 hover:underline">▶채우기</button>
                              )
                            )}
                          </td>
                        </tr>
                        );
                      })}
                      {isOpen && (
                        <tr className="h-8 border-t border-slate-200 bg-green-50 font-semibold text-green-700">
                          <td className="sticky left-0 z-10 bg-green-50 px-2">소계</td>
                          <td colSpan={3} />
                          {sub.map((v, i) => <td key={i} className="px-1 text-right tabular-nums">{v ? won(v) : ""}</td>)}
                          <td className="px-2 text-right tabular-nums">{won(sub.reduce((a, b) => a + b, 0))}</td>
                          <td />
                        </tr>
                      )}
                      {isOpen && (
                        <tr className="h-7">
                          <td className="sticky left-0 z-10 bg-white" />
                          <td className="px-2" colSpan={4 + yearIdx.length}>
                            <button onClick={() => addLine(cat)} className="text-[11px] text-indigo-600 hover:underline">+ 줄 추가{readonly ? " (수기)" : ""}</button>
                          </td>
                          <td />
                        </tr>
                      )}
                    </FragmentRows>
                  );
                })}

                {/* 합계 행 */}
                <tr className="h-9 border-t-2 border-slate-300 bg-rose-50 font-semibold text-rose-700">
                  <td className="sticky left-0 z-10 bg-rose-50 px-2">총 사용액</td>
                  <td colSpan={3} />
                  {yearIdx.map((gi) => <td key={gi} className="px-1 text-right tabular-nums">{expense[gi] ? won(expense[gi]) : ""}</td>)}
                  <td className="px-2 text-right tabular-nums">{won(yearIdx.reduce((s, gi) => s + expense[gi], 0))}</td>
                  <td />
                </tr>
                <tr className="h-9 bg-indigo-50 font-semibold text-indigo-700">
                  <td className="sticky left-0 z-10 bg-indigo-50 px-2">예상 잔액</td>
                  <td colSpan={3} />
                  {yearIdx.map((gi) => <td key={gi} className={`px-1 text-right tabular-nums ${balance[gi] < 0 ? "text-rose-600" : ""}`}>{won(balance[gi])}</td>)}
                  <td />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          {/* 항목별(대분류) 총합 요약 */}
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="mb-2 text-[13px] font-medium text-slate-700">항목별 총합 ({unit})</div>
            <div className="space-y-1.5">
              {catTotals.map((c) => (
                <div key={c.cat} className="flex items-center gap-2 text-[12px]">
                  <span className="w-24 shrink-0 truncate text-slate-600">{c.cat}</span>
                  <div className="h-2.5 flex-1 rounded-full bg-slate-100">
                    <div className="h-2.5 rounded-full bg-indigo-400" style={{ width: `${(c.total / maxCatTotal) * 100}%` }} />
                  </div>
                  <span className="w-32 shrink-0 text-right tabular-nums text-slate-700">{won(c.total)}</span>
                  <span className="w-12 shrink-0 text-right text-[11px] text-slate-400">{Math.round((c.total / (totalExpense || 1)) * 100)}%</span>
                </div>
              ))}
              <div className="flex items-center gap-2 border-t border-slate-100 pt-1.5 text-[12px] font-semibold">
                <span className="w-24 shrink-0">총 사용</span>
                <div className="flex-1" />
                <span className="w-32 shrink-0 text-right tabular-nums text-rose-700">{won(totalExpense)}</span>
                <span className="w-12 shrink-0" />
              </div>
            </div>
          </div>

          {plan.currency !== "KRW" && fx > 0 && (
            <p className="text-[11px] text-slate-400">USD 기준 · 원화 환산은 환율 {won(fx)}원 적용 (총 사용 ₩{won(totalExpense * fx)})</p>
          )}

          {showOrder && (
            <BudgetOrderModal
              cats={cats}
              totals={Object.fromEntries(catTotals.map((c) => [c.cat, c.total]))}
              unit={unit}
              onSave={(o) => { saveOrder(o); setShowOrder(false); }}
              onClose={() => setShowOrder(false)}
            />
          )}
        </>
      )}

      {showNew && (
        <NewPlanModal
          companyId={selectedDbId}
          currencies={currencies}
          onClose={() => setShowNew(false)}
          onCreated={(p) => { setActiveId(p.id); setShowNew(false); }}
        />
      )}

      {showEdit && plan && !readonly && (
        <EditPlanModal
          plan={plan}
          currencies={currencies}
          onSave={(patch) => { updatePlan.mutate({ id: plan.id, patch }); setShowEdit(false); }}
          onClose={() => setShowEdit(false)}
        />
      )}
    </div>
  );
}

function NewPlanModal({
  companyId, currencies, onClose, onCreated,
}: {
  companyId: number;
  currencies: FundCurrency[];
  onClose: () => void;
  onCreated: (plan: BudgetPlan) => void;
}) {
  const create = useCreatePlan();
  const createLine = useCreateLine();
  const now = new Date();
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState(currencies[0]?.code ?? "KRW");
  const [year, setYear] = useState(now.getFullYear());
  const [m1, setM1] = useState(1);
  const [m2, setM2] = useState(12);
  const [carry, setCarry] = useState("");
  const [seed, setSeed] = useState(true);
  const [busy, setBusy] = useState(false);
  const yearOpts = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];
  const PRESET = ["인건비", "임차료", "세금·공과금", "지급수수료", "광고선전비", "운영비", "기타"];

  async function submit() {
    if (!name.trim()) return alert("운용안 이름을 입력하세요.");
    const a = Math.min(m1, m2), b = Math.max(m1, m2);
    const periods: string[] = [];
    for (let m = a; m <= b; m++) periods.push(`${year}-${String(m).padStart(2, "0")}`);
    setBusy(true);
    try {
      const plan = await create.mutateAsync({
        company_id: companyId,
        name: name.trim(),
        currency,
        carryover: Number(carry.replace(/[^0-9.-]/g, "")) || 0,
        periods,
      });
      if (seed) {
        const zeros = periods.map(() => 0);
        await createLine.mutateAsync({ planId: plan.id, line: { kind: "INCOME", category: null, item: "매출", amounts: zeros, sort_order: 0 } });
        let so = 1;
        for (const c of PRESET) {
          await createLine.mutateAsync({ planId: plan.id, line: { kind: "EXPENSE", category: c, item: "항목1", amounts: zeros, sort_order: so++ } });
        }
      }
      onCreated(plan);
    } catch (e) {
      alert((e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "생성 실패");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">새 자금 운용안 만들기</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-slate-700">운용안 이름 *</label>
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 100))} placeholder="예: 2026년 운영예산" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-slate-700">통화</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                {(currencies.length ? currencies.map((c) => c.code) : ["KRW"]).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-slate-700">이월 잔액</label>
              <input value={carry} onChange={(e) => setCarry(e.target.value)} placeholder="0" className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-slate-700">기간</label>
            <div className="mt-1 flex items-center gap-1.5 text-[13px]">
              <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5">
                {yearOpts.map((y) => <option key={y} value={y}>{y}년</option>)}
              </select>
              <select value={m1} onChange={(e) => setM1(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}월</option>)}
              </select>
              <span className="text-slate-400">~</span>
              <select value={m2} onChange={(e) => setM2(Number(e.target.value))} className="rounded-md border border-slate-300 px-2 py-1.5">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}월</option>)}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[13px] text-slate-600">
            <input type="checkbox" checked={seed} onChange={(e) => setSeed(e.target.checked)} />
            기본 분류 자동 생성 (매출 · 인건비 · 임차료 · 세금·공과금 · 지급수수료 · 광고선전비 · 운영비 · 기타)
          </label>
          <p className="text-[11px] text-slate-400">만든 뒤 표에서 분류·항목을 자유롭게 추가·수정할 수 있습니다. (＋ 분류 추가 / + 줄 추가)</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={submit} disabled={busy} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">{busy ? "만드는 중…" : "만들기"}</button>
        </div>
      </div>
    </div>
  );
}

function EditPlanModal({
  plan, currencies, onSave, onClose,
}: {
  plan: BudgetPlan;
  currencies: FundCurrency[];
  onSave: (patch: { name: string; currency: string; carryover: number }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(plan.name);
  const [currency, setCurrency] = useState(plan.currency);
  const [carry, setCarry] = useState(String(Math.round(Number(plan.carryover) || 0)));

  function submit() {
    if (!name.trim()) return alert("운용안 이름을 입력하세요.");
    onSave({
      name: name.trim(),
      currency,
      carryover: Number(carry.replace(/[^0-9.-]/g, "")) || 0,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">운용안 수정</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-slate-700">운용안 이름 *</label>
            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 100))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-slate-700">통화</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                {(currencies.length ? currencies.map((c) => c.code) : ["KRW"]).map((c) => <option key={c} value={c}>{c}</option>)}
                {!currencies.some((c) => c.code === plan.currency) && <option value={plan.currency}>{plan.currency}</option>}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-slate-700">이월 잔액</label>
              <input value={carry} onChange={(e) => setCarry(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-right text-[13px]" />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            기간({plan.periods[0]}~{plan.periods[plan.periods.length - 1]})은 여기서 바꿀 수 없습니다. 다른 기간이 필요하면 &quot;새 운용안 만들기&quot;로 새로 만드세요(이미 입력된 월별 금액과 기간이 어긋날 수 있어서입니다).
            통화를 바꾸면 기존 입력 금액이 자동 환산되지 않으니 주의하세요.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={submit} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700">저장</button>
        </div>
      </div>
    </div>
  );
}

function BudgetOrderModal({
  cats, totals, unit, onSave, onClose,
}: {
  cats: string[];
  totals: Record<string, number>;
  unit: string;
  onSave: (order: string[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<string[]>(cats);
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= draft.length) return;
    const a = draft.slice();
    [a[i], a[j]] = [a[j], a[i]];
    setDraft(a);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">분류 순서 편집</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
        <p className="text-[12px] text-slate-500">▲▼로 순서를 바꾸고 저장하세요. 우측은 분류별 총합 ({unit}).</p>
        <ul className="mt-3 max-h-80 space-y-1 overflow-y-auto">
          {draft.map((c, i) => (
            <li key={c} className="flex items-center gap-2 rounded-md border border-slate-100 px-3 py-2 text-[13px]">
              <span className="w-5 shrink-0 text-center text-[11px] text-slate-400">{i + 1}</span>
              <span className="flex-1 truncate text-slate-700">{c}</span>
              <span className="shrink-0 tabular-nums text-slate-500">{won(totals[c] || 0)}</span>
              <span className="flex shrink-0 flex-col leading-none">
                <button onClick={() => move(i, -1)} disabled={i === 0} className="text-[10px] text-slate-400 hover:text-indigo-600 disabled:opacity-20">▲</button>
                <button onClick={() => move(i, 1)} disabled={i === draft.length - 1} className="text-[10px] text-slate-400 hover:text-indigo-600 disabled:opacity-20">▼</button>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">취소</button>
          <button onClick={() => onSave(draft)} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700">저장</button>
        </div>
      </div>
    </div>
  );
}

function FragmentRows({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
