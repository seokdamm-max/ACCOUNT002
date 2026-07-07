"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Props {
  companyId: number;
  onClose: () => void;
  onDone: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errDetail(e: unknown): string {
  return (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? "처리 실패";
}

export default function PopbillCollectModal({ companyId, onClose, onDone }: Props) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [sellBuy, setSellBuy] = useState<"SELL" | "BUY">("SELL");
  const [dateType, setDateType] = useState<"W" | "I">("W");
  const [start, setStart] = useState(monthStart());
  const [end, setEnd] = useState(today());
  const [busy, setBusy] = useState(false);
  const [statusText, setStatusText] = useState("");

  useEffect(() => {
    api.get("/popbill/status").then((r) => setConfigured(!!r.data?.configured)).catch(() => setConfigured(false));
  }, []);

  async function run() {
    setBusy(true);
    setStatusText("수집 요청 중…");
    try {
      const req = await api.post("/popbill/hometax/request", {
        company_id: companyId, sell_buy: sellBuy, date_type: dateType, start, end,
      });
      const jobId = req.data.job_id as string;

      // 상태 폴링 (완료 jobState=3)
      let done = false;
      for (let i = 0; i < 40; i++) {
        await sleep(2000);
        const st = await api.get("/popbill/hometax/state", { params: { company_id: companyId, job_id: jobId } });
        const js = Number(st.data?.jobState);
        const ec = Number(st.data?.errorCode);
        setStatusText(`수집 진행 중… (상태 ${js}${st.data?.count ? `, ${st.data.count}건` : ""})`);
        if (ec && ec !== 0) throw new Error(st.data?.errorReason || `수집 오류(${ec})`);
        if (js === 3) { done = true; break; }
      }
      if (!done) throw new Error("수집이 시간 내 완료되지 않았습니다. 잠시 후 다시 시도하세요.");

      setStatusText("가져오는 중…");
      const imp = await api.post("/popbill/hometax/import", {
        company_id: companyId, job_id: jobId, sell_buy: sellBuy,
      });
      const { total, imported, skipped } = imp.data;
      setStatusText(`완료: 수집 ${total}건 · 등록 ${imported}건 · 중복/제외 ${skipped}건`);
      onDone();
    } catch (e) {
      setStatusText("");
      alert(errDetail(e) || (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">홈택스 수집 (팝빌)</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {configured === false && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] leading-relaxed text-amber-700">
            팝빌이 아직 설정되지 않았습니다. 관리자가 <code>backend/.env</code>에
            <b> POPBILL_LINK_ID·POPBILL_SECRET_KEY</b>를 입력하고, 팝빌에서 해당 사업자번호의
            <b> 홈택스 수집 등록</b>(홈택스 ID/PW 또는 공동인증서)을 완료해야 합니다.
          </div>
        )}

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-500">구분</span>
              <select value={sellBuy} onChange={(e) => setSellBuy(e.target.value as "SELL" | "BUY")} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                <option value="SELL">매출 (발행분)</option>
                <option value="BUY">매입 (수취분)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500">기준일자</span>
              <select value={dateType} onChange={(e) => setDateType(e.target.value as "W" | "I")} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
                <option value="W">작성일자</option>
                <option value="I">발행일자</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
            <span className="text-slate-400">~</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          </div>
          {statusText && <p className="text-[12px] text-indigo-600">{statusText}</p>}
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
          ※ 팝빌에서 홈택스 세금계산서를 수집한 뒤 우리 시스템으로 가져옵니다(국세청 승인번호 기준 중복 제외).
          수집은 수십 초 걸릴 수 있습니다.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50">닫기</button>
          <button onClick={run} disabled={busy || configured === false} className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50">
            {busy ? "처리 중..." : "수집 & 가져오기"}
          </button>
        </div>
      </div>
    </div>
  );
}
