// 자금일보 기본 검색기간 계산 (영업일/공휴일 기준)
//
// 규칙:
//  · 종료일(귀속일) = 오늘 − 1일
//  · 시작일 = 오늘 이전 '마지막 영업일'(주말·공휴일을 건너뛴 가장 최근 영업일)
//    → 월요일이면 금요일~일요일, 휴일이 끼면 휴일 전 영업일 ~ 휴일(어제)까지

// 대한민국 공휴일 (※ 음력 명절(설날·추석)·부처님오신날은 매년 확인·수정 필요)
const HOLIDAYS = new Set<string>([
  // 2025
  "2025-01-01", "2025-01-28", "2025-01-29", "2025-01-30",
  "2025-03-01", "2025-03-03", "2025-05-05", "2025-05-06",
  "2025-06-06", "2025-08-15",
  "2025-10-03", "2025-10-05", "2025-10-06", "2025-10-07", "2025-10-08", "2025-10-09",
  "2025-12-25",
  // 2026
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18",
  "2026-03-01", "2026-03-02", "2026-05-05", "2026-05-24", "2026-05-25",
  "2026-06-06", "2026-08-15",
  "2026-09-24", "2026-09-25", "2026-09-26",
  "2026-10-03", "2026-10-09", "2026-12-25",
  // 2027
  "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09",
  "2027-03-01", "2027-05-05", "2027-05-13",
  "2027-06-06", "2027-06-07", "2027-08-15", "2027-08-16",
  "2027-09-14", "2027-09-15", "2027-09-16",
  "2027-10-03", "2027-10-04", "2027-10-09", "2027-10-11", "2027-12-25",
]);

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6; // 일(0)·토(6)
export const isHoliday = (d: Date) => HOLIDAYS.has(iso(d));
export const isBusinessDay = (d: Date) => !isWeekend(d) && !isHoliday(d);

/** 기준일 이전(미포함)의 가장 최근 영업일. */
export function prevBusinessDay(base: Date): Date {
  let x = addDays(base, -1);
  let guard = 0;
  while ((isWeekend(x) || isHoliday(x)) && guard < 30) {
    x = addDays(x, -1);
    guard += 1;
  }
  return x;
}

/** 자금일보 기본 검색기간(시작일 ~ 종료일=어제). */
export function defaultFundRange(base: Date = new Date()): { start: string; end: string } {
  const end = addDays(base, -1); // 귀속일 = 오늘 - 1
  const startDate = prevBusinessDay(base); // 오늘 이전 마지막 영업일
  const start = startDate <= end ? startDate : end; // 항상 start <= end
  return { start: iso(start), end: iso(end) };
}
