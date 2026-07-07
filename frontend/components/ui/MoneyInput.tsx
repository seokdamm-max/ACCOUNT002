"use client";

import * as React from "react";

type Props = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  value: string | number | null | undefined;
  /** 숫자만 남긴 문자열을 전달("" 가능). 소비측에서 Number() 변환. */
  onChange: (digits: string) => void;
};

function toDigits(s: string): string {
  // 정수부만 사용(백엔드 Decimal "3000000.00" 의 소수부 무시) + 숫자만 추출
  return (s ?? "").toString().split(".")[0].replace(/[^0-9]/g, "");
}

/** 입력 중 3자리마다 콤마를 자동 표시하는 금액 입력(원화 정수). */
export default function MoneyInput({ value, onChange, ...rest }: Props) {
  const digits = toDigits(value == null ? "" : String(value));
  const display = digits === "" ? "" : Number(digits).toLocaleString("en-US");
  return (
    <input
      type="text"
      inputMode="numeric"
      value={display}
      onChange={(e) => onChange(toDigits(e.target.value))}
      {...rest}
    />
  );
}
