"use client";

import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { formatKRW } from "@/lib/format";
import MoneyInput from "@/components/ui/MoneyInput";
import BizPartnerModal from "@/components/biz-partners/BizPartnerModal";

const schema = z.object({
  invoice_type: z.enum(["ISSUE", "RECEIVE"]),
  trade_type: z.enum(["TAXABLE", "ZERO", "EXEMPT"]),
  issue_date: z.string().min(1, "일자를 입력하세요"),
  supply_amount: z.coerce.number().min(1, "공급가를 입력하세요"),
  counterpart_name: z.string().optional(),
  counterpart_biz_no: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function TaxInvoiceForm({
  companyDbId,
  onSubmit,
  disabled,
}: {
  companyDbId: number | null;
  onSubmit: (body: Record<string, unknown>) => void;
  disabled?: boolean;
}) {
  const [showPicker, setShowPicker] = useState(false);
  const {
    register,
    control,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      invoice_type: "ISSUE",
      trade_type: "TAXABLE",
      issue_date: new Date().toISOString().slice(0, 10),
      supply_amount: 1_000_000,
    },
  });

  const supply = Number(watch("supply_amount")) || 0;
  const trade = watch("trade_type");
  const tax = trade === "TAXABLE" ? Math.round(supply * 0.1) : 0;

  const submit = (v: FormValues) => {
    if (companyDbId === null) return;
    onSubmit({ company_id: companyDbId, ...v });
  };

  return (
    <form
      onSubmit={handleSubmit(submit)}
      className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="text-[13px] font-medium text-slate-700">세금계산서 작성</div>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-[11px] uppercase text-slate-400">구분</span>
          <select {...register("invoice_type")} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
            <option value="ISSUE">매출(발행)</option>
            <option value="RECEIVE">매입(수취)</option>
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] uppercase text-slate-400">과세유형</span>
          <select {...register("trade_type")} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]">
            <option value="TAXABLE">과세</option>
            <option value="ZERO">영세율</option>
            <option value="EXEMPT">면세</option>
          </select>
        </label>
      </div>

      <label className="block">
        <span className="text-[11px] uppercase text-slate-400">작성일자</span>
        <input type="date" {...register("issue_date")} className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
      </label>

      <div className="block">
        <span className="text-[11px] uppercase text-slate-400">거래처</span>
        <div className="mt-1 flex gap-1">
          <input {...register("counterpart_name")} placeholder="상호 (선택)" className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            disabled={companyDbId === null}
            className="shrink-0 rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1.5 text-[12px] text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            거래처 선택
          </button>
        </div>
        <input {...register("counterpart_biz_no")} placeholder="사업자번호 (선택)" inputMode="numeric" className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]" />
      </div>

      {showPicker && companyDbId !== null && (
        <BizPartnerModal
          companyId={companyDbId}
          onClose={() => setShowPicker(false)}
          onSelect={(p) => {
            setValue("counterpart_name", p.name);
            setValue("counterpart_biz_no", p.biz_no ?? "");
          }}
        />
      )}

      <label className="block">
        <span className="text-[11px] uppercase text-slate-400">공급가액</span>
        <Controller
          control={control}
          name="supply_amount"
          render={({ field }) => (
            <MoneyInput
              value={field.value}
              onChange={(v) => field.onChange(v === "" ? 0 : Number(v))}
              className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-[13px]"
            />
          )}
        />
        {errors.supply_amount && (
          <span className="text-[11px] text-red-600">{errors.supply_amount.message}</span>
        )}
      </label>

      <dl className="space-y-1 border-t border-slate-100 pt-2 text-[12px]">
        <div className="flex justify-between text-slate-500">
          <dt>세액 (10%)</dt>
          <dd>{formatKRW(tax)}</dd>
        </div>
        <div className="flex justify-between font-medium text-indigo-700">
          <dt>합계</dt>
          <dd>{formatKRW(supply + tax)}</dd>
        </div>
      </dl>

      <button
        type="submit"
        disabled={disabled || companyDbId === null}
        className="w-full rounded-md bg-indigo-600 py-2 text-[13px] font-medium text-white hover:bg-indigo-700 disabled:bg-slate-300"
      >
        {companyDbId === null ? "사업체 선택 필요" : "작성"}
      </button>
    </form>
  );
}
