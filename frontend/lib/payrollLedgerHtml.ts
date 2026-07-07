// 급여대장 출력(팝업 인쇄) HTML — 세무양식(직원당 3행) 재현. /payroll/ledger 응답 사용.

export type LedgerColumn = { key: string; label: string; num: boolean };
export type LedgerData = {
  company_name: string;
  year: number;
  month: number;
  columns?: LedgerColumn[];
  lines: Record<string, string | number>[];
  totals: Record<string, number>;
};

const f = (v: unknown) => Number(v) || 0;
const n = (v: unknown) => {
  const x = Math.round(f(v));
  return x ? x.toLocaleString("ko-KR") : "";
};
const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const other = (r: Record<string, unknown>) =>
  f(r.transport_allowance) + f(r.other_allowance) + f(r.overtime_pay) + f(r.bonus);

export function buildPayrollLedgerHtml(d: LedgerData): string {
  const lines = d.lines ?? [];
  const t = d.totals ?? {};
  const paid = lines.find((r) => r.paid_date)?.paid_date;
  const paidTxt = paid ? ` [지급:${esc(paid)}]` : "";

  const header = `
    <tr>
      <th colspan="2">인적사항</th>
      <th colspan="4">기 본 급 여 및 제 수 당</th>
      <th colspan="6">공 제 및 차 인 지 급 액</th>
      <th rowspan="4" class="sign">영수인</th>
    </tr>
    <tr>
      <th>사원번호</th><th>성 명</th><th>기본급</th><th>식대</th><th>제수당</th><th></th>
      <th>국민연금</th><th>건강보험</th><th>고용보험</th><th>장기요양보험료</th><th>소득세</th><th>지방소득세</th>
    </tr>
    <tr>
      <th>입사일</th><th>직 급</th><th></th><th></th><th></th><th></th>
      <th>건강보험정산</th><th>요양보험정산</th><th>고용보험정산</th><th></th><th></th><th>공제합계</th>
    </tr>
    <tr>
      <th>퇴사일</th><th>부 서</th><th></th><th></th><th></th><th>지급합계</th>
      <th></th><th></th><th></th><th></th><th></th><th>차인지급액</th>
    </tr>`;

  const body = lines.length
    ? lines
        .map((r) => {
          return `
      <tr>
        <td class="c">${esc(r.emp_no)}</td><td class="c">${esc(r.name)}</td>
        <td class="num">${n(r.base_salary)}</td><td class="num">${n(r.meal_allowance)}</td><td class="num">${n(other(r))}</td><td></td>
        <td class="num">${n(r.national_pension_ee)}</td><td class="num">${n(r.health_insurance_ee)}</td><td class="num">${n(r.employment_ins_ee)}</td><td class="num">${n(r.ltc_insurance_ee)}</td><td class="num">${n(r.income_tax)}</td><td class="num">${n(r.local_income_tax)}</td>
        <td rowspan="3" class="sign"></td>
      </tr>
      <tr>
        <td class="c">${esc(r.join_date)}</td><td class="c">${esc(r.position)}</td>
        <td></td><td></td><td></td><td></td>
        <td></td><td></td><td></td><td></td><td></td><td class="num">${n(r.total_deduction)}</td>
      </tr>
      <tr class="blk">
        <td class="c">${esc(r.resign_date)}</td><td class="c">${esc(r.department)}</td>
        <td></td><td></td><td></td><td class="num">${n(r.gross_pay)}</td>
        <td></td><td></td><td></td><td></td><td></td><td class="num">${n(r.net_pay)}</td>
      </tr>`;
        })
        .join("")
    : `<tr><td colspan="13" class="empty">급여 데이터가 없습니다. 급여 관리에서 먼저 급여를 계산하세요.</td></tr>`;

  const totals = lines.length
    ? `
      <tr class="total">
        <td rowspan="3" colspan="2" class="c">합계(${lines.length}명)</td>
        <td class="num">${n(t.base_salary)}</td><td class="num">${n(t.meal_allowance)}</td><td class="num">${n(
          lines.reduce((s, r) => s + other(r), 0)
        )}</td><td></td>
        <td class="num">${n(t.national_pension_ee)}</td><td class="num">${n(t.health_insurance_ee)}</td><td class="num">${n(t.employment_ins_ee)}</td><td class="num">${n(t.ltc_insurance_ee)}</td><td class="num">${n(t.income_tax)}</td><td class="num">${n(t.local_income_tax)}</td>
        <td rowspan="3" class="sign"></td>
      </tr>
      <tr class="total"><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td class="num">${n(t.total_deduction)}</td></tr>
      <tr class="total"><td></td><td></td><td></td><td class="num">${n(t.gross_pay)}</td><td></td><td></td><td></td><td></td><td class="num">${n(t.net_pay)}</td></tr>`
    : "";

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>급여대장</title>
<style>
  body{font-family:'Malgun Gothic',sans-serif;color:#111;font-size:11px;padding:14px;margin:0}
  .title{text-align:center;font-size:16px;font-weight:700;margin:0 0 6px}
  .sub{display:flex;justify-content:space-between;font-size:11px;color:#333;margin-bottom:6px}
  table{border-collapse:collapse;width:100%;table-layout:fixed}
  th,td{border:1px solid #333;padding:3px 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  th{background:#eef2f7;text-align:center;font-weight:600}
  td.num{text-align:right}
  td.c{text-align:center}
  td.sign,th.sign{width:44px}
  tr.blk td{border-bottom:2px solid #333}
  tr.total td{background:#fdf3d6;font-weight:700}
  td.empty{text-align:center;color:#94a3b8;padding:20px}
  @media print{ @page{ size:A4 landscape; margin:8mm } }
</style></head><body>
  <div class="title">${d.year}년${String(d.month).padStart(2, "0")}월분 급여대장</div>
  <div class="sub"><span>${esc(d.company_name)} &nbsp; 정렬: 코드순</span><span>[귀속:${d.year}년${String(d.month).padStart(2, "0")}월]${paidTxt}</span><span>page : 1/1</span></div>
  <table>
    <thead>${header}</thead>
    <tbody>${body}${totals}</tbody>
  </table>
</body></html>`;
}
