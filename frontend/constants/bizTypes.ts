// 사업체 유형 단일 출처(SSOT).
// 조직형태(biz_type)와 과세유형(vat_type)은 서로 독립된 축이다.

export const BIZ_TYPE_OPTIONS = [
  { value: "CORP_STOCK", label: "주식회사" },
  { value: "CORP_LLC", label: "유한회사" },
  { value: "CORP_LLLC", label: "유한책임회사" },
  { value: "CORP_LP", label: "합자회사" },
  { value: "CORP_GP", label: "합명회사" },
  { value: "CORP_ETC", label: "기타법인" },
  { value: "INDIVIDUAL", label: "개인사업자" },
] as const;

export const VAT_TYPE_OPTIONS = [
  { value: "GENERAL", label: "일반과세" },
  { value: "SIMPLIFIED", label: "간이과세" },
  { value: "EXEMPT", label: "면세" },
] as const;

export const BIZ_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  BIZ_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

export const VAT_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  VAT_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

/** 법인 계열(CORP_*) 여부. 개인사업자(INDIVIDUAL)는 false. */
export function isCorporate(bizType: string): boolean {
  return typeof bizType === "string" && bizType.startsWith("CORP");
}

/** 유형 배지 색상: 법인 계열 = violet, 개인 = amber. */
export function bizBadgeClass(bizType: string): string {
  return isCorporate(bizType)
    ? "bg-violet-100 text-violet-700"
    : "bg-amber-100 text-amber-700";
}

export function bizTypeLabel(bizType: string): string {
  return BIZ_TYPE_LABEL[bizType] ?? bizType;
}

export function vatTypeLabel(vatType: string): string {
  return VAT_TYPE_LABEL[vatType] ?? vatType;
}
