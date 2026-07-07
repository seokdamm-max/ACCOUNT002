"use client";

export const BANK_OPTIONS = [
  { code: "KB", label: "국민은행", type: "BANK" },
  { code: "SHINHAN", label: "신한은행", type: "BANK" },
  { code: "IBK", label: "기업은행", type: "BANK" },
  { code: "HANA", label: "하나은행", type: "BANK" },
  { code: "WOORI", label: "우리은행", type: "BANK" },
  { code: "SHINHAN_CARD", label: "신한 법인카드", type: "CARD" },
  { code: "KB_CARD", label: "국민 법인카드", type: "CARD" },
];

export default function BankSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-[11px] uppercase text-slate-400">은행 / 카드</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] focus:border-indigo-500 focus:outline-none"
      >
        <optgroup label="은행">
          {BANK_OPTIONS.filter((b) => b.type === "BANK").map((b) => (
            <option key={b.code} value={b.code}>
              {b.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="법인카드">
          {BANK_OPTIONS.filter((b) => b.type === "CARD").map((b) => (
            <option key={b.code} value={b.code}>
              {b.label}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
