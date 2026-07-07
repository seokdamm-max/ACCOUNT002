"use client";

import { useEffect, useState } from "react";
import {
  useCreateCompany,
  useUpdateCompany,
  type Company,
  type CompanyCreate,
} from "@/lib/hooks/useCompanies";
import { BIZ_TYPE_OPTIONS, VAT_TYPE_OPTIONS } from "@/constants/bizTypes";
import CompanyAccountsSection from "@/components/companies/CompanyAccountsSection";

interface Props {
  open: boolean;
  onClose: () => void;
  company?: Company | null; // 있으면 수정 모드
}

const INDUSTRY_TYPES = [
  { value: "IT_CONSULTING", label: "IT/컨설팅" },
  { value: "ECOMMERCE", label: "전자상거래" },
  { value: "MANUFACTURING", label: "제조업" },
  { value: "SERVICE", label: "서비스업" },
  { value: "RETAIL", label: "소매업" },
  { value: "WHOLESALE", label: "도매업" },
  { value: "CONSTRUCTION", label: "건설업" },
  { value: "OTHER", label: "기타" },
];

type FormState = {
  code: string;
  name: string;
  biz_type: string;
  industry_type: string;
  vat_type: string;
  biz_reg_no: string;
  corp_reg_no: string;
  fiscal_year_end: string;
  representative_name: string;
  address: string;
};

const defaultForm: FormState = {
  code: "",
  name: "",
  biz_type: "CORP_STOCK",
  industry_type: "IT_CONSULTING",
  vat_type: "GENERAL",
  biz_reg_no: "",
  corp_reg_no: "",
  fiscal_year_end: "12",
  representative_name: "",
  address: "",
};

export default function CompanyRegisterModal({ open, onClose, company }: Props) {
  const isEdit = !!company;
  const [form, setForm] = useState<FormState>(defaultForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null); // 신규 등록 후 계좌 추가용
  const create = useCreateCompany();
  const update = useUpdateCompany();

  // 계좌 섹션을 붙일 대상 회사 id: 수정모드=기존, 신규모드=방금 등록한 id
  const accountsCompanyId = company?.id ?? savedId;

  // 수정 모드: 열릴 때 기존 값으로 프리필. 등록 모드: 기본값.
  useEffect(() => {
    if (!open) return;
    if (company) {
      setForm({
        code: company.code,
        name: company.name,
        biz_type: company.biz_type,
        industry_type: company.industry_type,
        vat_type: company.vat_type,
        biz_reg_no: company.biz_reg_no ?? "",
        corp_reg_no: company.corp_reg_no ?? "",
        fiscal_year_end: String(company.fiscal_year_end ?? 12),
        representative_name: company.representative_name ?? "",
        address: company.address ?? "",
      });
    } else {
      setForm(defaultForm);
    }
    setSavedId(null);
    setError("");
  }, [open, company]);

  if (!open) return null;

  const set = (field: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isEdit && company) {
        await update.mutateAsync({
          id: company.id,
          patch: {
            name: form.name.trim(),
            biz_type: form.biz_type,
            industry_type: form.industry_type,
            vat_type: form.vat_type,
            biz_reg_no: form.biz_reg_no.replace(/-/g, ""),
            fiscal_year_end: Number(form.fiscal_year_end),
            corp_reg_no: form.corp_reg_no.replace(/-/g, "") || undefined,
            representative_name: form.representative_name.trim() || undefined,
            address: form.address.trim() || undefined,
          },
        });
      } else {
        const payload: CompanyCreate = {
          // code 미전송 → 서버가 자동 할당(C001, C002, …)
          name: form.name.trim(),
          biz_type: form.biz_type,
          industry_type: form.industry_type,
          vat_type: form.vat_type,
          biz_reg_no: form.biz_reg_no.replace(/-/g, ""),
          fiscal_year_end: Number(form.fiscal_year_end),
        };
        if (form.corp_reg_no.trim()) payload.corp_reg_no = form.corp_reg_no.replace(/-/g, "");
        if (form.representative_name.trim()) payload.representative_name = form.representative_name.trim();
        if (form.address.trim()) payload.address = form.address.trim();
        const created = await create.mutateAsync(payload);
        // 등록 직후 닫지 않고 계좌 등록 단계로 전환
        setSavedId(created.id);
        setLoading(false);
        return;
      }
      setForm(defaultForm);
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(msg ?? (isEdit ? "수정 중 오류가 발생했습니다." : "등록 중 오류가 발생했습니다."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-800">
            {isEdit ? "업체 수정" : savedId ? "회사 통장(계좌) 등록" : "관리 업체 등록"}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        {savedId && !isEdit && (
          <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
            ✓ 업체가 등록되었습니다. 아래에서 회사 통장(계좌)을 등록하세요. (건너뛰려면 &quot;완료&quot;)
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!(savedId && !isEdit) && (
          <div className="grid grid-cols-2 gap-4">
            {/* 업체코드 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">업체코드</label>
              {isEdit ? (
                <>
                  <input
                    value={form.code}
                    disabled
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-slate-100 px-3 py-1.5 text-[13px] text-slate-400"
                  />
                  <p className="mt-0.5 text-[11px] text-slate-400">업체코드는 변경할 수 없습니다</p>
                </>
              ) : (
                <>
                  <div className="mt-1 flex h-[34px] items-center rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 text-[13px] text-slate-400">
                    자동 할당 (C001, C002, …)
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">등록 시 다음 번호가 자동 부여됩니다</p>
                </>
              )}
            </div>

            {/* 결산월 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">결산월</label>
              <select
                value={form.fiscal_year_end}
                onChange={(e) => set("fiscal_year_end", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{m}월</option>
                ))}
              </select>
            </div>

            {/* 업체명 */}
            <div className="col-span-2">
              <label className="block text-[12px] font-medium text-slate-700">업체명 *</label>
              <input
                required
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="㈜회사이름"
              />
            </div>

            {/* 사업자유형 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">사업자 유형 *</label>
              <select
                value={form.biz_type}
                onChange={(e) => set("biz_type", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              >
                {BIZ_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* 부가세 유형 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">부가세 유형 *</label>
              <select
                value={form.vat_type}
                onChange={(e) => set("vat_type", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              >
                {VAT_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* 업종 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">업종 *</label>
              <select
                value={form.industry_type}
                onChange={(e) => set("industry_type", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
              >
                {INDUSTRY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>

            {/* 사업자등록번호 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">사업자등록번호 *</label>
              <input
                required
                value={form.biz_reg_no}
                onChange={(e) => set("biz_reg_no", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="123-45-67890"
                maxLength={12}
              />
            </div>

            {/* 법인등록번호 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">
                법인등록번호 <span className="text-slate-400">(선택)</span>
              </label>
              <input
                value={form.corp_reg_no}
                onChange={(e) => set("corp_reg_no", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="110111-1234567"
                maxLength={14}
              />
            </div>

            {/* 대표자명 */}
            <div>
              <label className="block text-[12px] font-medium text-slate-700">
                대표자명 <span className="text-slate-400">(선택)</span>
              </label>
              <input
                value={form.representative_name}
                onChange={(e) => set("representative_name", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="홍길동"
              />
            </div>

            {/* 주소 */}
            <div className="col-span-2">
              <label className="block text-[12px] font-medium text-slate-700">
                주소 <span className="text-slate-400">(선택)</span>
              </label>
              <input
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-1.5 text-[13px]"
                placeholder="서울시 강남구 ..."
              />
            </div>
          </div>
          )}

          {accountsCompanyId != null && (
            <div className="mt-1">
              <CompanyAccountsSection companyId={accountsCompanyId} />
            </div>
          )}

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] text-red-600">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            {!(savedId && !isEdit) && (
              <button
                type="button"
                onClick={() => { setForm(defaultForm); setError(""); onClose(); }}
                className="rounded-md border border-slate-300 px-4 py-1.5 text-[13px] text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
            )}
            {savedId && !isEdit ? (
              <button
                type="button"
                onClick={() => { setForm(defaultForm); setError(""); onClose(); }}
                className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700"
              >
                완료
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="rounded-md bg-indigo-600 px-4 py-1.5 text-[13px] text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {loading ? "저장 중..." : isEdit ? "수정 저장" : "업체 등록"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
