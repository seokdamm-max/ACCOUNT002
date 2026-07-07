// 5개 사업체 상수 (DEV_SPEC §9-2)

export type CompanyTag = {
  id: string; // 'all' | 'C001'~'C005'
  dbId: number | null; // 백엔드 companies.id (1~5), 전체는 null
  name: string;
  color: string; // tailwind 클래스 (배경/글자)
  type?: "simplified";
};

export const COMPANIES: CompanyTag[] = [
  { id: "all", dbId: null, name: "전체 현황", color: "bg-slate-100 text-slate-700" },
  { id: "C001", dbId: 1, name: "㈜테크솔루션", color: "bg-violet-100 text-violet-800" },
  { id: "C002", dbId: 2, name: "㈜디자인웍스", color: "bg-blue-100 text-blue-800" },
  { id: "C003", dbId: 3, name: "㈜커머스플러스", color: "bg-green-100 text-green-800" },
  { id: "C004", dbId: 4, name: "㈜이노베이션", color: "bg-amber-100 text-amber-800" },
  {
    id: "C005",
    dbId: 5,
    name: "스마트몰",
    color: "bg-pink-100 text-pink-800",
    type: "simplified",
  },
];
