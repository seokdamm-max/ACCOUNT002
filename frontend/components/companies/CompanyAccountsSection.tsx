"use client";

import { useState } from "react";
import {
  useFundAccounts,
  useCreateFundAccount,
  useDeleteFundAccount,
} from "@/lib/hooks/useFundAccounts";
import { useFundCurrencies } from "@/lib/hooks/useFundCurrencies";
import { BANK_OPTIONS, BANK_GROUPS } from "@/constants/banks";

const CUSTOM = "__custom__";

interface Props {
  companyId: number;
}

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

/** 업체별 회사 통장(계좌) 등록·목록. 은행은 목록에서 선택하거나 직접 입력. */
export default function CompanyAccountsSection({ companyId }: Props) {
  const { data: accounts = [] } = useFundAccounts(companyId);
  const { data: currencies = [] } = useFundCurrencies(companyId);
  const create = useCreateFundAccount();
  const del = useDeleteFundAccount();

  const [bank, setBank] = useState(BANK_OPTIONS[0].label);
  const [customBank, setCustomBank] = useState("");
  const [name, setName] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [currency, setCurrency] = useState("KRW");

  const curOptions = currencies.length > 0 ? currencies.map((c) => c.code) : ["KRW", "USD"];
  const bankName = bank === CUSTOM ? customBank.trim() : bank;

  async function add() {
    if (!bankName) return alert("은행을 선택하거나 입력하세요.");
    const alias = name.trim() || `${bankName} 통장`;
    try {
      await create.mutateAsync({
        company_id: companyId,
        name: alias.slice(0, 50),
        bank_name: bankName.slice(0, 50),
        account_no: accountNo.trim() || null,
        currency: currency || "KRW",
        sort_order: 100 + accounts.length,
      });
      setName("");
      setAccountNo("");
      setCustomBank("");
    } catch (e) {
      alert(errDetail(e));
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <div className="mb-2 text-[12px] font-semibold text-slate-700">회사 통장(계좌)</div>

      {/* 등록 폼 */}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] text-slate-500">은행</label>
          <select
            value={bank}
            onChange={(e) => setBank(e.target.value)}
            className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px]"
          >
            {BANK_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {BANK_OPTIONS.filter((b) => b.group === g).map((b) => (
                  <option key={b.code} value={b.code === "003x" ? CUSTOM : b.label}>
                    {b.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500">통화</label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px]"
          >
            {curOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {bank === CUSTOM && (
          <div className="col-span-2">
            <label className="block text-[11px] text-slate-500">은행명 직접 입력</label>
            <input
              value={customBank}
              onChange={(e) => setCustomBank(e.target.value.slice(0, 50))}
              placeholder="예: OO상호저축은행"
              className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px]"
            />
          </div>
        )}

        <div>
          <label className="block text-[11px] text-slate-500">별칭 <span className="text-slate-400">(선택)</span></label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 50))}
            placeholder="예: 국민 일반 / 국민 외화"
            className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px]"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500">계좌번호 <span className="text-slate-400">(선택)</span></label>
          <input
            value={accountNo}
            onChange={(e) => setAccountNo(e.target.value.slice(0, 50))}
            placeholder="123-45-6789"
            className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[12px]"
          />
        </div>
      </div>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={add}
          disabled={create.isPending}
          className="rounded-md bg-sky-600 px-3 py-1 text-[12px] text-white hover:bg-sky-700 disabled:opacity-50"
        >
          계좌 추가
        </button>
      </div>

      {/* 목록 */}
      <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
        {accounts.length === 0 ? (
          <div className="py-3 text-center text-[11px] text-slate-400">등록된 계좌가 없습니다. 통장별로 추가하세요(원화·외화 각각).</div>
        ) : (
          accounts.map((a) => (
            <div key={a.id} className="flex items-center gap-2 rounded-md border border-slate-100 bg-white px-2.5 py-1.5 text-[12px]">
              <span className="font-medium text-slate-700">{a.name}</span>
              <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500">{a.currency}</span>
              <span className="text-[11px] text-slate-400">{[a.bank_name, a.account_no].filter(Boolean).join(" · ")}</span>
              <button
                type="button"
                onClick={() => { if (confirm(`'${a.name}' 계좌를 삭제할까요? (연결된 거래는 '계좌 미지정'으로 남습니다)`)) del.mutate(a.id); }}
                className="ml-auto text-[11px] text-slate-400 hover:text-rose-600"
              >
                삭제
              </button>
            </div>
          ))
        )}
      </div>
      <p className="mt-1.5 text-[10px] text-slate-400">
        여기 등록한 계좌는 자금일보 [엑셀 가져오기]에서 선택해 통장별로 분리 관리됩니다. 외화 통장은 통화를 USD 등으로 지정하세요.
      </p>
    </div>
  );
}
