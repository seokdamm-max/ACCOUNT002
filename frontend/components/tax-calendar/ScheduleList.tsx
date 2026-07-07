"use client";

import { type TaxSchedule, type ScheduleStatus } from "@/lib/hooks/useTaxSchedules";

const SCHEDULE_LABELS: Record<string, string> = {
  VAT_PRELIM_1: "부가가치세 예정(1기)",
  VAT_FINAL_1: "부가가치세 확정(1기)",
  VAT_PRELIM_2: "부가가치세 예정(2기)",
  VAT_FINAL_2: "부가가치세 확정(2기)",
  VAT_SIMPLIFIED: "간이과세 부가세",
  BIZ_STATUS: "면세 사업장현황신고",
  CORP_TAX: "법인세 신고",
  INCOME_TAX: "종합소득세 신고",
  WITHHOLDING: "원천세 신고",
};

const STATUS_STYLES: Record<ScheduleStatus, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  FILED: "bg-green-100 text-green-800",
  PAID: "bg-blue-100 text-blue-800",
  OVERDUE: "bg-red-100 text-red-800",
};

const STATUS_LABELS: Record<ScheduleStatus, string> = {
  PENDING: "신고예정",
  FILED: "신고완료",
  PAID: "납부완료",
  OVERDUE: "기한초과",
};

function dDayBadge(dueDate: string, status: ScheduleStatus) {
  if (status !== "PENDING") return null;
  const days = Math.ceil(
    (new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  if (days < 0) return <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">D+{Math.abs(days)}</span>;
  const color =
    days <= 3 ? "bg-red-100 text-red-700" :
    days <= 7 ? "bg-orange-100 text-orange-700" :
    days <= 14 ? "bg-yellow-100 text-yellow-700" :
    "bg-slate-100 text-slate-600";
  return (
    <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${color}`}>
      D-{days}
    </span>
  );
}

interface Props {
  schedules: TaxSchedule[];
  onFile: (id: number) => void;
  filing: boolean;
}

export default function ScheduleList({ schedules, onFile, filing }: Props) {
  if (schedules.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-[13px] text-slate-400">
        세무 일정이 없습니다.
        <br />
        <span className="text-[12px]">상단 &ldquo;일정 생성&rdquo; 버튼으로 연간 일정을 자동 생성하세요.</span>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 bg-white text-[13px]">
        <thead className="bg-slate-50">
          <tr>
            {["신고 종류", "신고 기간", "납부기한", "D-일수", "예상금액", "상태", ""].map((h) => (
              <th
                key={h}
                className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {schedules.map((s) => (
            <tr key={s.id} className="hover:bg-slate-50">
              <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-800">
                {SCHEDULE_LABELS[s.schedule_type] ?? s.schedule_type}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">
                {s.period_start} ~ {s.period_end}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-slate-600">{s.due_date}</td>
              <td className="whitespace-nowrap px-4 py-2.5">
                {dDayBadge(s.due_date, s.status)}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right text-slate-700">
                {s.estimated_amount != null
                  ? s.estimated_amount.toLocaleString("ko-KR") + "원"
                  : "—"}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5">
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    STATUS_STYLES[s.status] ?? "bg-slate-100 text-slate-600"
                  }`}
                >
                  {STATUS_LABELS[s.status] ?? s.status}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5">
                {s.status === "PENDING" && (
                  <button
                    disabled={filing}
                    onClick={() => onFile(s.id)}
                    className="text-[11px] text-indigo-600 hover:underline disabled:opacity-40"
                  >
                    신고완료 처리
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
