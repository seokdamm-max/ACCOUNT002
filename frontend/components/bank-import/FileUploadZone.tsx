"use client";

import { useCallback } from "react";
import { useDropzone } from "react-dropzone";

export default function FileUploadZone({
  onFile,
  busy,
}: {
  onFile: (file: File) => void;
  busy?: boolean;
}) {
  const onDrop = useCallback(
    (accepted: File[]) => {
      if (accepted[0]) onFile(accepted[0]);
    },
    [onFile]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: false,
    accept: {
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
      "application/vnd.ms-excel": [".xls"],
      "text/csv": [".csv"],
    },
  });

  return (
    <div
      {...getRootProps()}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors ${
        isDragActive
          ? "border-indigo-500 bg-indigo-50"
          : "border-slate-300 bg-slate-50 hover:border-indigo-400"
      }`}
    >
      <input {...getInputProps()} />
      <div className="text-2xl">📄</div>
      <p className="mt-2 text-[13px] text-slate-600">
        {busy
          ? "업로드 중…"
          : isDragActive
          ? "여기에 놓으세요"
          : "통장·카드 파일(xlsx/csv)을 드래그하거나 클릭해 선택"}
      </p>
      <p className="mt-1 text-[11px] text-slate-400">은행/카드 형식 자동 파싱 + AI 분류</p>
    </div>
  );
}
