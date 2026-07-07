"use client";

import { useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { calcBusinessWithholding } from "@/constants/taxRates";
import { formatKRW } from "@/lib/format";
import MoneyInput from "@/components/ui/MoneyInput";

const schema = z.object({
  gross: z.coerce.number().min(1, "지급액을 입력하세요"),
  projectName: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function FreelancerPayment() {
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  const {
    register,
    control,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { gross: 1_000_000 },
  });

  const gross = Number(watch("gross")) || 0;
  const wh = calcBusinessWithholding(gross);

  const onSubmit = () => {
    // 실제 저장은 freelancer 등록 + 인증 토큰 필요(후속). 현재는 안내만.
    setSubmitMsg(
      "미리보기 완료. 실제 저장은 프리랜서 등록 + 로그인 후 가능합니다."
    );
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="rounded-lg border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 text-[13px] font-medium text-slate-700">
        사업소득 지급 (프리랜서 3.3%)
      </div>
      <label className="mb-2 block">
        <span className="text-[11px] uppercase text-slate-400">지급 총액</span>
        <Controller
          control={control}
          name="gross"
          render={({ field }) => (
            <MoneyInput
              value={field.value}
              onChange={(v) => field.onChange(v === "" ? 0 : Number(v))}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-[13px] focus:border-indigo-500 focus:outline-none"
            />
          )}
        />
        {errors.gross && (
          <span className="text-[11px] text-red-600">{errors.gross.message}</span>
        )}
      </label>
      <label className="mb-3 block">
        <span className="text-[11px] uppercase text-slate-400">프로젝트명</span>
        <input
          {...register("projectName")}
          placeholder="(선택)"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-[13px] focus:border-indigo-500 focus:outline-none"
        />
      </label>

      <dl className="space-y-1 border-t border-slate-100 pt-3 text-[12px]">
        <div className="flex justify-between">
          <dt className="text-slate-500">소득세 (3%)</dt>
          <dd>{formatKRW(wh.incomeTax)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500">지방소득세 (0.3%)</dt>
          <dd>{formatKRW(wh.localTax)}</dd>
        </div>
        <div className="flex justify-between text-slate-500">
          <dt>원천징수 합계</dt>
          <dd>{formatKRW(wh.total)}</dd>
        </div>
        <div className="flex justify-between border-t border-slate-100 pt-1.5 font-medium text-indigo-700">
          <dt>실지급액</dt>
          <dd>{formatKRW(wh.net)}</dd>
        </div>
      </dl>

      <button
        type="submit"
        className="mt-3 w-full rounded-md bg-indigo-600 py-2 text-[13px] font-medium text-white hover:bg-indigo-700"
      >
        지급 등록
      </button>
      {submitMsg && (
        <p className="mt-2 text-[11px] text-slate-500">{submitMsg}</p>
      )}
    </form>
  );
}
