"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useAccounts,
  useCreateAccount,
  useJournalEntries,
  usePostJournal,
  useDeleteJournal,
  useGeneralLedger,
  useTrialBalance,
  ACCOUNT_TYPE_LABEL,
  type AccountType,
} from "@/lib/hooks/useLedger";
import JournalEntryModal from "@/components/ledger/JournalEntryModal";

const won = (n: string | number) => Number(n).toLocaleString("en-US");
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

type Tab = "entries" | "ledger" | "trial" | "accounts";
const TABS: { key: Tab; label: string }[] = [
  { key: "entries", label: "전표" },
  { key: "ledger", label: "총계정원장" },
  { key: "trial", label: "합계잔액시산표" },
  { key: "accounts", label: "계정과목" },
];

export default function LedgerPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [tab, setTab] = useState<Tab>("entries");

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-slate-800">{companyName} · 전표·장부</h2>
      </div>
      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium ${
              tab === t.key ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "entries" && <EntriesTab companyId={selectedDbId} />}
      {tab === "ledger" && <LedgerTab companyId={selectedDbId} />}
      {tab === "trial" && <TrialTab companyId={selectedDbId} />}
      {tab === "accounts" && <AccountsTab companyId={selectedDbId} />}
    </div>
  );
}

/* ── 전표 ── */
function EntriesTab({ companyId }: { companyId: number }) {
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const [modalOpen, setModalOpen] = useState(false);
  const { data: accounts = [] } = useAccounts(companyId);
  const { data: entries = [], isLoading } = useJournalEntries(companyId, { start, end });
  const post = usePostJournal();
  const del = useDeleteJournal();

  const sumDebit = (e: { lines: { debit: number | string }[] }) =>
    e.lines.reduce((s, l) => s + Number(l.debit || 0), 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" />
          <span className="text-[12px] text-slate-400">~</span>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" />
        </div>
        <button onClick={() => setModalOpen(true)} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700">
          전표 입력
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {isLoading ? (
          <div className="py-10 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">전표가 없습니다.</div>
        ) : (
          <table className="min-w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">전표번호</th>
                <th className="px-3 py-2 font-medium">일자</th>
                <th className="px-3 py-2 font-medium">적요</th>
                <th className="px-3 py-2 font-medium text-right">금액</th>
                <th className="px-3 py-2 font-medium">상태</th>
                <th className="px-3 py-2 font-medium text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2 font-mono text-[12px]">{e.entry_no}</td>
                  <td className="px-3 py-2 text-slate-600">{e.entry_date}</td>
                  <td className="px-3 py-2 text-slate-600">{e.description ?? "-"}</td>
                  <td className="px-3 py-2 text-right">{won(sumDebit(e))}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded px-1.5 py-0.5 text-[11px] ${e.status === "POSTED" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                      {e.status === "POSTED" ? "전기" : "미전기"}
                    </span>
                    {e.source_type && e.source_type !== "MANUAL" && (
                      <span className="ml-1 text-[10px] text-slate-400">{e.source_type}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      {e.status !== "POSTED" && (
                        <>
                          <button onClick={() => post.mutate(e.id)} className="text-[12px] text-indigo-600 hover:underline">전기</button>
                          <button
                            onClick={() => { if (confirm("전표를 삭제하시겠습니까?")) del.mutate(e.id); }}
                            className="text-[12px] text-red-500 hover:underline"
                          >
                            삭제
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <JournalEntryModal open={modalOpen} onClose={() => setModalOpen(false)} companyId={companyId} accounts={accounts} />
    </div>
  );
}

/* ── 총계정원장 ── */
function LedgerTab({ companyId }: { companyId: number }) {
  const { data: accounts = [] } = useAccounts(companyId);
  const [code, setCode] = useState("");
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const { data: rows = [] } = useGeneralLedger(companyId, code, { start, end });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select value={code} onChange={(e) => setCode(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
          <option value="">계정 선택</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.account_code}>{a.account_code} {a.account_name}</option>
          ))}
        </select>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" />
        <span className="text-[12px] text-slate-400">~</span>
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" />
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {!code ? (
          <div className="py-10 text-center text-[13px] text-slate-400">계정을 선택하세요.</div>
        ) : rows.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">내역이 없습니다.</div>
        ) : (
          <table className="min-w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">일자</th>
                <th className="px-3 py-2 font-medium">전표번호</th>
                <th className="px-3 py-2 font-medium">적요</th>
                <th className="px-3 py-2 font-medium text-right">차변</th>
                <th className="px-3 py-2 font-medium text-right">대변</th>
                <th className="px-3 py-2 font-medium text-right">잔액</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 text-slate-600">{r.entry_date}</td>
                  <td className="px-3 py-2 font-mono text-[12px]">{r.entry_no}</td>
                  <td className="px-3 py-2 text-slate-500">{r.description ?? "-"}</td>
                  <td className="px-3 py-2 text-right">{Number(r.debit) ? won(r.debit) : "-"}</td>
                  <td className="px-3 py-2 text-right">{Number(r.credit) ? won(r.credit) : "-"}</td>
                  <td className="px-3 py-2 text-right font-medium">{won(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ── 합계잔액시산표 ── */
function TrialTab({ companyId }: { companyId: number }) {
  const [asOf, setAsOf] = useState(today());
  const { data: rows = [] } = useTrialBalance(companyId, asOf);
  const totalDebit = rows.reduce((s, r) => s + Number(r.debit), 0);
  const totalCredit = rows.reduce((s, r) => s + Number(r.credit), 0);
  const balanced = totalDebit === totalCredit;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-slate-500">기준일</span>
        <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-[12px]" />
        <span className={`text-[12px] ${balanced ? "text-green-600" : "text-red-500"}`}>
          {balanced ? "✓ 차변=대변 일치" : "✗ 불일치"}
        </span>
      </div>
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {rows.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">전표 데이터가 없습니다.</div>
        ) : (
          <table className="min-w-full text-[13px]">
            <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">계정</th>
                <th className="px-3 py-2 font-medium">유형</th>
                <th className="px-3 py-2 font-medium text-right">차변</th>
                <th className="px-3 py-2 font-medium text-right">대변</th>
                <th className="px-3 py-2 font-medium text-right">잔액</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.account_code}>
                  <td className="px-3 py-2 text-slate-700"><span className="font-mono text-[12px] text-slate-400">{r.account_code}</span> {r.account_name}</td>
                  <td className="px-3 py-2 text-slate-500">{r.account_type ? ACCOUNT_TYPE_LABEL[r.account_type] ?? r.account_type : "-"}</td>
                  <td className="px-3 py-2 text-right">{won(r.debit)}</td>
                  <td className="px-3 py-2 text-right">{won(r.credit)}</td>
                  <td className="px-3 py-2 text-right font-medium">{won(r.balance)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                <td className="px-3 py-2" colSpan={2}>합계</td>
                <td className="px-3 py-2 text-right">{won(totalDebit)}</td>
                <td className="px-3 py-2 text-right">{won(totalCredit)}</td>
                <td className="px-3 py-2 text-right">{won(totalDebit - totalCredit)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ── 계정과목 ── */
function AccountsTab({ companyId }: { companyId: number }) {
  const { data: accounts = [] } = useAccounts(companyId);
  const create = useCreateAccount();
  const [form, setForm] = useState({ account_code: "", account_name: "", account_type: "EXPENSE" as AccountType });
  const [error, setError] = useState("");

  async function add() {
    setError("");
    if (!form.account_code.trim() || !form.account_name.trim()) return setError("코드와 이름을 입력하세요.");
    try {
      await create.mutateAsync({ company_id: companyId, ...form });
      setForm({ account_code: "", account_name: "", account_type: "EXPENSE" });
    } catch (err: unknown) {
      setError((err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "추가 실패");
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div>
          <label className="block text-[11px] text-slate-500">코드</label>
          <input value={form.account_code} onChange={(e) => setForm({ ...form, account_code: e.target.value })} placeholder="9999" className="mt-1 w-24 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500">계정명</label>
          <input value={form.account_name} onChange={(e) => setForm({ ...form, account_name: e.target.value })} placeholder="계정과목명" className="mt-1 w-48 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500">유형</label>
          <select value={form.account_type} onChange={(e) => setForm({ ...form, account_type: e.target.value as AccountType })} className="mt-1 rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
            {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <button onClick={add} disabled={create.isPending} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">추가</button>
        {error && <span className="text-[12px] text-red-600">{error}</span>}
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-[13px]">
          <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">코드</th>
              <th className="px-3 py-2 font-medium">계정명</th>
              <th className="px-3 py-2 font-medium">유형</th>
              <th className="px-3 py-2 font-medium">구분</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {accounts.map((a) => (
              <tr key={a.id}>
                <td className="px-3 py-2 font-mono text-[12px]">{a.account_code}</td>
                <td className="px-3 py-2 text-slate-700">{a.account_name}</td>
                <td className="px-3 py-2 text-slate-500">{ACCOUNT_TYPE_LABEL[a.account_type] ?? a.account_type}</td>
                <td className="px-3 py-2 text-[11px] text-slate-400">{a.company_id == null ? "공통" : "사용자"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
