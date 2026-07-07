// 4대보험 요율 (백엔드 core/payroll/insurance.py 미러, 2026 기준)
// 클라이언트 미리보기 계산용 — 10원 단위 반올림으로 백엔드와 일치.

export const INSURANCE_RATES_2026 = {
  nationalPension: { rate: 0.045, minBase: 370_000, maxBase: 6_170_000 },
  healthInsurance: { rate: 0.03545, ltcRate: 0.1295 },
  employmentInsurance: { rate: 0.009 },
};

// 업종별 산재요율 (사업주 부담)
export const ACCIDENT_RATES: Record<string, number> = {
  IT_CONSULTING: 0.007,
  IT_SERVICE: 0.007,
  ECOMMERCE: 0.009,
  RETAIL: 0.009,
};
export const DEFAULT_ACCIDENT_RATE = 0.007;

const round10 = (n: number) => Math.round(n / 10) * 10;

export type InsuranceBreakdown = {
  employee: {
    nationalPension: number;
    healthInsurance: number;
    ltcInsurance: number;
    employmentIns: number;
    total: number;
  };
  employer: {
    nationalPension: number;
    healthInsurance: number;
    ltcInsurance: number;
    employmentIns: number;
    accidentIns: number;
    total: number;
  };
};

/** 월급 + 업종 → 4대보험 직원/사업주 분해 (백엔드 calculate_insurance 미러). */
export function calcInsurance(
  monthlyPay: number,
  companyType = "IT_SERVICE"
): InsuranceBreakdown {
  const { nationalPension, healthInsurance, employmentInsurance } =
    INSURANCE_RATES_2026;

  const base = Math.min(
    Math.max(monthlyPay, nationalPension.minBase),
    nationalPension.maxBase
  );
  const pensionEe = round10(base * nationalPension.rate);
  const healthEe = round10(monthlyPay * healthInsurance.rate);
  const ltcEe = round10(healthEe * healthInsurance.ltcRate);
  const employEe = round10(monthlyPay * employmentInsurance.rate);
  const accidentEr = round10(
    monthlyPay * (ACCIDENT_RATES[companyType] ?? DEFAULT_ACCIDENT_RATE)
  );

  return {
    employee: {
      nationalPension: pensionEe,
      healthInsurance: healthEe,
      ltcInsurance: ltcEe,
      employmentIns: employEe,
      total: pensionEe + healthEe + ltcEe + employEe,
    },
    employer: {
      nationalPension: pensionEe,
      healthInsurance: healthEe,
      ltcInsurance: ltcEe,
      employmentIns: employEe,
      accidentIns: accidentEr,
      total: pensionEe + healthEe + ltcEe + employEe + accidentEr,
    },
  };
}

/** 사업소득 원천징수 3.3% (백엔드 withholding 미러). */
export function calcBusinessWithholding(gross: number) {
  const incomeTax = Math.round(gross * 0.03);
  const localTax = Math.round(incomeTax * 0.1);
  const total = incomeTax + localTax;
  return { incomeTax, localTax, total, net: gross - total };
}
