"use client";

import { useState } from "react";
import { useCurrentCompany } from "@/lib/hooks/useCompanies";
import { useUpload } from "@/lib/hooks/useBankImport";
import BankSelector from "@/components/bank-import/BankSelector";
import FileUploadZone from "@/components/bank-import/FileUploadZone";
import ClassificationResult from "@/components/bank-import/ClassificationResult";
import GuideBox from "@/components/common/GuideBox";

export default function BankImportPage() {
  const { selectedDbId, companyName } = useCurrentCompany();

  const [bankCode, setBankCode] = useState("KB");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useUpload();

  const handleFile = (file: File) => {
    setError(null);
    if (selectedDbId === null) {
      setError("상단에서 업체를 선택하세요.");
      return;
    }
    upload.mutate(
      {
        companyId: selectedDbId,
        bankCode,
        accountType: bankCode.includes("CARD") ? "CARD" : "BANK",
        file,
      },
      {
        onSuccess: (r) => setBatchId(r.batch_id),
        onError: () => setError("업로드 실패 (로그인 토큰/백엔드 확인)."),
      }
    );
  };

  return (
    <div className="space-y-6">
      <GuideBox
        storageKey="bank-import"
        title="통장·카드 내역 업로드 안내"
        steps={[
          "은행에서 해당 월의 거래내역을 엑셀(.xlsx)·CSV로 내려받으세요. (인터넷뱅킹 → 거래내역 조회 → 엑셀 다운로드)",
          "왼쪽에서 은행을 선택한 뒤 파일을 끌어다 놓거나 클릭해 업로드하면 자동으로 계정과목이 분류됩니다.",
          "분류 결과를 확인·수정하고 '전표 반영'하면 장부에 기록됩니다.",
        ]}
        note={
          <>
            <b>인식 컬럼</b>: 거래일자 · 적요/내용 · 출금 · 입금 · 잔액 (은행마다 열 이름이 달라도 자동 인식). 헤더 위 안내문구가 있어도 됩니다.<br />
            <b>국민은행 외화계좌</b>처럼 <b>.xls 인데 실제로는 웹표(HTML)</b>인 파일도 그대로 올리면 인식합니다.<br />
            열 이름이 특이해 인식이 안 되면 <b>설정 → 은행 양식</b>에서 컬럼 매핑을 등록하세요.
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4 md:col-span-1">
          <div className="text-[13px] font-medium text-slate-700">업로드</div>
          <div className="text-[12px] text-slate-500">대상: {companyName}</div>
          <BankSelector value={bankCode} onChange={setBankCode} />
          <FileUploadZone onFile={handleFile} busy={upload.isPending} />
          {upload.data && (
            <div className="rounded-md bg-slate-50 p-2 text-[12px] text-slate-600">
              총 {upload.data.total}건 · 자동분류 {upload.data.auto_classified} · 검토{" "}
              {upload.data.review_required}
            </div>
          )}
          {error && <div className="text-[12px] text-red-600">{error}</div>}
        </div>

        <div className="md:col-span-2">
          <ClassificationResult batchId={batchId} />
        </div>
      </div>
    </div>
  );
}
