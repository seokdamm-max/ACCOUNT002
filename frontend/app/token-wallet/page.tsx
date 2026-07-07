"use client";

import { useMemo, useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import {
  useTokenWallets,
  useTokenTransfers,
  useDeleteTokenWallet,
  useDeleteTokenTransfer,
  type TokenWallet,
  type TokenTransfer,
} from "@/lib/hooks/useTokenWallet";
import TokenWalletModal from "@/components/token-wallet/TokenWalletModal";
import TokenTransferModal from "@/components/token-wallet/TokenTransferModal";
import GuideBox from "@/components/common/GuideBox";

function fmtNum(v: string | number): string {
  const n = Number(v);
  if (!n) return "0";
  return n.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

function shortAddr(addr: string | null): string {
  if (!addr) return "-";
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 8)}...${addr.slice(-6)}`;
}

async function copyAddr(addr: string | null) {
  if (!addr) return;
  try {
    await navigator.clipboard.writeText(addr);
  } catch {
    /* noop */
  }
}

const ALL_TIER = "전체";

export default function TokenWalletPage() {
  const { selectedDbId, companyName } = useCurrentCompany();
  const [tierFilter, setTierFilter] = useState(ALL_TIER);
  const [showInactive, setShowInactive] = useState(false);
  const { data: wallets = [], isLoading: walletsLoading } = useTokenWallets(selectedDbId, showInactive);
  const deleteWallet = useDeleteTokenWallet();

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editWallet, setEditWallet] = useState<TokenWallet | null>(null);

  const [transferWalletFilter, setTransferWalletFilter] = useState<number | "ALL">("ALL");
  const { data: transfers = [], isLoading: transfersLoading } = useTokenTransfers(selectedDbId, {
    walletId: transferWalletFilter === "ALL" ? null : transferWalletFilter,
  });
  const deleteTransfer = useDeleteTokenTransfer();

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [editTransfer, setEditTransfer] = useState<TokenTransfer | null>(null);
  const [defaultFromWalletId, setDefaultFromWalletId] = useState<number | null>(null);

  const tiers = useMemo(() => {
    const set = new Set<string>();
    wallets.forEach((w) => set.add(w.tier || "미지정"));
    return [ALL_TIER, ...Array.from(set).sort()];
  }, [wallets]);

  const filteredWallets = useMemo(
    () => (tierFilter === ALL_TIER ? wallets : wallets.filter((w) => (w.tier || "미지정") === tierFilter)),
    [wallets, tierFilter]
  );

  const totalBalance = useMemo(
    () => filteredWallets.reduce((s, w) => s + Number(w.balance), 0),
    [filteredWallets]
  );

  function openCreateWallet() {
    setEditWallet(null);
    setWalletModalOpen(true);
  }
  function openEditWallet(w: TokenWallet) {
    setEditWallet(w);
    setWalletModalOpen(true);
  }
  function openCreateTransfer(fromWalletId?: number) {
    setEditTransfer(null);
    setDefaultFromWalletId(fromWalletId ?? null);
    setTransferModalOpen(true);
  }
  function openEditTransfer(t: TokenTransfer) {
    setEditTransfer(t);
    setDefaultFromWalletId(null);
    setTransferModalOpen(true);
  }

  if (selectedDbId == null) {
    return <div className="py-16 text-center text-[13px] text-slate-400">상단에서 업체를 선택하세요.</div>;
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-slate-800">{companyName} · 토큰 지갑 관리</h2>
      </div>

      <GuideBox
        storageKey="token-wallet"
        title="토큰 지갑·이체 관리 안내"
        steps={[
          "지갑(Ledger, 거래소 지갑 등)을 먼저 등록하세요. Tier·용도·배분수량·소각·락정책 등을 함께 기록할 수 있습니다.",
          "지갑 간, 또는 지갑↔외부(거래소·마케팅 대행사 등) 이동은 '이체 등록'으로 남기세요. 이동 사유는 필수 입력입니다.",
          "각 지갑의 잔고는 등록한 초기 잔고에 이체 내역(입금·출금)을 더하고 빼서 자동 계산됩니다.",
        ]}
        note="주소·트랜잭션 해시는 온체인 조회용 참고 정보이며, 실제 온체인 전송을 대신 실행하지 않습니다."
      />

      {/* Tier 탭 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {tiers.map((t) => (
            <button
              key={t}
              onClick={() => setTierFilter(t)}
              className={`-mb-px rounded-t-md border-b-2 px-3 py-1.5 text-[13px] ${
                tierFilter === t
                  ? "border-indigo-600 font-medium text-indigo-700"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-[12px] text-slate-500">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          비활성 지갑 포함
        </label>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="text-[12px] text-slate-400">{tierFilter} 합산 잔고</div>
        <div className="mt-1 text-xl font-bold text-slate-800">{fmtNum(totalBalance)}</div>
        <div className="mt-1 text-[11px] text-slate-400">지갑 {filteredWallets.length}개</div>
      </div>

      {/* 지갑 목록 */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
          <div className="text-[13px] font-medium text-slate-700">지갑 목록</div>
          <button onClick={openCreateWallet} className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-[12px] font-medium text-indigo-700 hover:bg-indigo-100">
            ＋ 지갑 등록
          </button>
        </div>
        {walletsLoading && wallets.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : filteredWallets.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">등록된 지갑이 없습니다.</div>
        ) : (
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[1100px] text-[13px]">
              <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">지갑명</th>
                  <th className="px-3 py-2 font-medium">용도</th>
                  <th className="px-3 py-2 font-medium">Tier</th>
                  <th className="px-3 py-2 font-medium">주소</th>
                  <th className="px-3 py-2 text-right font-medium">배분수량</th>
                  <th className="px-3 py-2 text-right font-medium">소각</th>
                  <th className="px-3 py-2 text-right font-medium">잔고</th>
                  <th className="px-3 py-2 font-medium">락정책</th>
                  <th className="px-3 py-2 text-right font-medium">매월락해제</th>
                  <th className="px-3 py-2 font-medium">배분일자</th>
                  <th className="px-3 py-2 text-right font-medium">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredWallets.map((w) => (
                  <tr key={w.id} className={`hover:bg-slate-50 ${!w.is_active ? "opacity-50" : ""}`}>
                    <td className="px-3 py-2 font-medium text-slate-700">
                      {w.name}
                      {!w.is_active && <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-400">비활성</span>}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{w.purpose ?? "-"}</td>
                    <td className="px-3 py-2 text-slate-500">{w.tier ?? "-"}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                      {w.address ? (
                        <button onClick={() => copyAddr(w.address)} title={w.address} className="hover:text-indigo-600">
                          {shortAddr(w.address)}
                        </button>
                      ) : "-"}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{fmtNum(w.allocated_amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{fmtNum(w.burned_amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold text-slate-800">{fmtNum(w.balance)}</td>
                    <td className="max-w-[180px] truncate px-3 py-2 text-[11px] text-slate-500" title={w.lock_policy ?? ""}>{w.lock_policy ?? "-"}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-600">{w.monthly_unlock_amount ? fmtNum(w.monthly_unlock_amount) : "-"}</td>
                    <td className="px-3 py-2 text-slate-500">{w.alloc_date ?? "-"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => openCreateTransfer(w.id)} className="text-[12px] text-emerald-600 hover:underline">이체</button>
                        <button onClick={() => openEditWallet(w)} className="text-[12px] text-indigo-600 hover:underline">수정</button>
                        <button
                          onClick={() => { if (confirm(`'${w.name}' 지갑을 삭제하시겠습니까? (이체 이력이 있으면 비활성 처리됩니다)`)) deleteWallet.mutate(w.id); }}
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
        )}
      </div>

      {/* 이체 내역 */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="text-[13px] font-medium text-slate-700">이체 내역</div>
            <select
              value={transferWalletFilter}
              onChange={(e) => setTransferWalletFilter(e.target.value === "ALL" ? "ALL" : Number(e.target.value))}
              className="rounded-md border border-slate-300 px-2 py-1 text-[12px] text-slate-600"
            >
              <option value="ALL">전체 지갑</option>
              {wallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <button onClick={() => openCreateTransfer()} className="rounded-md border border-indigo-300 bg-indigo-50 px-3 py-1 text-[12px] font-medium text-indigo-700 hover:bg-indigo-100">
            ＋ 이체 등록
          </button>
        </div>
        {transfersLoading && transfers.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">불러오는 중...</div>
        ) : transfers.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-slate-400">이체 내역이 없습니다.</div>
        ) : (
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[900px] text-[13px]">
              <thead className="bg-slate-50 text-left text-[12px] text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">일자</th>
                  <th className="px-3 py-2 font-medium">출발</th>
                  <th className="px-3 py-2 font-medium">도착</th>
                  <th className="px-3 py-2 text-right font-medium">수량</th>
                  <th className="px-3 py-2 font-medium">사유</th>
                  <th className="px-3 py-2 font-medium">메모</th>
                  <th className="px-3 py-2 text-right font-medium">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-slate-600">{t.txn_date}</td>
                    <td className="px-3 py-2 text-slate-700">{t.from_label}</td>
                    <td className="px-3 py-2 text-slate-700">{t.to_label}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-800">{fmtNum(t.amount)}</td>
                    <td className="max-w-[220px] truncate px-3 py-2 text-slate-600" title={t.reason}>{t.reason}</td>
                    <td className="max-w-[160px] truncate px-3 py-2 text-slate-500" title={t.memo ?? ""}>{t.memo ?? "-"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button onClick={() => openEditTransfer(t)} className="text-[12px] text-indigo-600 hover:underline">수정</button>
                        <button
                          onClick={() => { if (confirm("이 이체 내역을 삭제하시겠습니까?")) deleteTransfer.mutate(t.id); }}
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
        )}
      </div>

      {walletModalOpen && (
        <TokenWalletModal companyId={selectedDbId} wallet={editWallet} onClose={() => setWalletModalOpen(false)} />
      )}
      {transferModalOpen && (
        <TokenTransferModal
          companyId={selectedDbId}
          wallets={wallets}
          transfer={editTransfer}
          defaultWalletId={defaultFromWalletId}
          onClose={() => setTransferModalOpen(false)}
        />
      )}
    </div>
  );
}
