// 자금일보 출력(팝업 인쇄) HTML 생성. /fund/report 응답을 양식 HTML로 변환.

type Detail = { account: string; counterparty: string; detail: string; amount: number; note: string };
type DayBal = { prev: number; inc: number; dec: number; cur: number };
type Day = {
  date: string;
  krw: DayBal;
  usd: DayBal;
  deposits_krw: Detail[];
  withdrawals_krw: Detail[];
  deposits_usd: Detail[];
  withdrawals_usd: Detail[];
};
type Report = { company_name: string; start: string; end: string; days: Day[] };

const won = (n: number) => Math.round(n).toLocaleString("ko-KR");
const usd = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const esc = (s: string) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const nextDay = (iso: string) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
};

const _approval = () => `
<table class="approval">
  <tr>
    <td rowspan="2" class="ap-label">결<br/>재</td>
    <td class="ap-h">담당</td><td class="ap-h">검토</td><td class="ap-h">승인</td>
  </tr>
  <tr><td class="ap-sign"></td><td class="ap-sign"></td><td class="ap-sign"></td></tr>
</table>`;

function _balanceTable(title: string, cashLabel: string, b: DayBal, fmt: (n: number) => string, unit?: string): string {
  const u = unit ? ` <span class="unit">(${unit})</span>` : "";
  return `
<div class="sectitle">${title}${u}</div>
<table class="grid">
  <tr><th>구  분</th><th class="r">전일잔액</th><th class="r">증가액</th><th class="r">감소액</th><th class="r">당일잔액</th><th>비고</th></tr>
  <tr><td>${cashLabel}</td><td class="r">0</td><td class="r">0</td><td class="r">0</td><td class="r">0</td><td></td></tr>
  <tr><td>보통예금</td><td class="r">${fmt(b.prev)}</td><td class="r">${fmt(b.inc)}</td><td class="r">${fmt(b.dec)}</td><td class="r">${fmt(b.cur)}</td><td></td></tr>
  <tr class="sub"><td>합 계</td><td class="r">${fmt(b.prev)}</td><td class="r">${fmt(b.inc)}</td><td class="r">${fmt(b.dec)}</td><td class="r">${fmt(b.cur)}</td><td></td></tr>
</table>`;
}

function _detailTable(title: string, rows: Detail[], totalLabel: string, fmt: (n: number) => string): string {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const body = rows.length
    ? rows.map((r) => `<tr><td>${esc(r.counterparty) || "—"}</td><td>${esc(r.detail) || "—"}</td><td class="r">${fmt(r.amount)}</td><td>${esc(r.note)}</td></tr>`).join("")
    : `<tr><td>—</td><td></td><td class="r">0</td><td></td></tr>`;
  return `
<div class="sectitle">${title}</div>
<table class="grid">
  <tr><th>거래처</th><th>내역</th><th class="r">금액</th><th>비고</th></tr>
  ${body}
  <tr class="sub"><td>${totalLabel}</td><td></td><td class="r">${fmt(total)}</td><td></td></tr>
</table>`;
}

function _daySheet(company: string, d: Day, writtenDate?: string): string {
  const usdDep = d.deposits_usd.length ? _detailTable("※ 외환 입금 세부 내역", d.deposits_usd, "입 금 합 계", usd) : "";
  const usdWit = d.withdrawals_usd.length ? _detailTable("※ 외환 출금 세부 내역", d.withdrawals_usd, "출 금 합 계", usd) : "";
  return `
<div class="sheet">
  ${_approval()}
  <div class="title">자 금 일 보</div>
  <div class="clear"></div>
  <div class="meta"><b>${esc(company)}</b><span>작성일 ${writtenDate ?? d.date} · 귀속일 ${nextDay(d.date)}</span></div>
  ${_balanceTable("※ 현금/보통예금 내역", "원화 현금 시재", d.krw, won)}
  ${_balanceTable("※ 외화/보통예금 내역", "외화 현금 시재", d.usd, usd, "USD")}
  ${_detailTable("※ 입금 세부 내역", d.deposits_krw, "입 금 합 계", won)}
  ${_detailTable("※ 출금 세부 내역", d.withdrawals_krw, "출 금 합 계", won)}
  ${usdDep}${usdWit}
</div>`;
}

export function buildFundReportHtml(report: Report, writtenDate?: string): string {
  const sheets = report.days.length
    ? report.days.map((d) => _daySheet(report.company_name, d, writtenDate)).join("")
    : `<div class="sheet"><div class="title">자 금 일 보</div><p style="text-align:center;color:#94a3b8;margin-top:24px">${report.start} ~ ${report.end} 기간에 자금 입출금 내역이 없습니다.</p></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>자금일보 ${report.start}~${report.end}</title>
<style>
  body{font-family:'Malgun Gothic','맑은 고딕',sans-serif;color:#1e293b;font-size:12px;padding:14px;margin:0}
  .sheet{border:1px solid #94a3b8;border-radius:6px;padding:16px 18px;margin-bottom:18px}
  .sheet + .sheet{page-break-before:always}
  .title{text-align:center;font-size:19px;font-weight:bold;letter-spacing:8px;padding-top:6px}
  .clear{clear:both}
  .meta{display:flex;justify-content:space-between;margin-top:8px;color:#475569;border-bottom:1px solid #cbd5e1;padding-bottom:6px}
  .sectitle{font-weight:bold;margin:12px 0 4px}
  .unit{color:#94a3b8;font-weight:normal}
  table.grid{width:100%;border-collapse:collapse;font-size:11px}
  table.grid th,table.grid td{border:1px solid #cbd5e1;padding:3px 7px}
  table.grid th{background:#f1f5f9;text-align:left}
  table.grid .r,td.r,th.r{text-align:right}
  table.grid tr.sub td{background:#f8fafc;font-weight:bold}
  table.approval{float:right;border-collapse:collapse;font-size:10px;margin:0 0 4px 10px}
  table.approval td{border:1px solid #94a3b8;text-align:center}
  .ap-label{padding:2px 5px;background:#f8fafc;font-weight:bold}
  .ap-h{padding:2px 14px;background:#f1f5f9;font-weight:bold}
  .ap-sign{height:34px;min-width:54px}
  @media print{.sheet{border:1px solid #94a3b8}}
</style></head><body>${sheets}</body></html>`;
}
