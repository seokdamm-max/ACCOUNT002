// 국내 은행/금융기관 목록 (계좌 등록용). code=금융기관 표준코드(있으면), label=표시명.
// 통장 계좌 등록 시 bank_name 에 label 을 저장한다.

export type BankOption = { code: string; label: string; group: string };

export const BANK_OPTIONS: BankOption[] = [
  // 시중은행
  { code: "004", label: "국민은행", group: "시중은행" },
  { code: "088", label: "신한은행", group: "시중은행" },
  { code: "020", label: "우리은행", group: "시중은행" },
  { code: "081", label: "하나은행", group: "시중은행" },
  { code: "011", label: "NH농협은행", group: "시중은행" },
  { code: "003", label: "IBK기업은행", group: "시중은행" },
  { code: "023", label: "SC제일은행", group: "시중은행" },
  { code: "027", label: "한국씨티은행", group: "시중은행" },
  // 인터넷전문은행
  { code: "090", label: "카카오뱅크", group: "인터넷은행" },
  { code: "089", label: "케이뱅크", group: "인터넷은행" },
  { code: "092", label: "토스뱅크", group: "인터넷은행" },
  // 지방은행
  { code: "032", label: "부산은행", group: "지방은행" },
  { code: "039", label: "경남은행", group: "지방은행" },
  { code: "031", label: "iM뱅크(대구은행)", group: "지방은행" },
  { code: "034", label: "광주은행", group: "지방은행" },
  { code: "037", label: "전북은행", group: "지방은행" },
  { code: "035", label: "제주은행", group: "지방은행" },
  // 국책·특수
  { code: "002", label: "KDB산업은행", group: "국책·특수" },
  { code: "007", label: "수협은행", group: "국책·특수" },
  { code: "008", label: "수출입은행", group: "국책·특수" },
  // 상호금융·우체국
  { code: "045", label: "새마을금고", group: "상호금융·우체국" },
  { code: "048", label: "신협", group: "상호금융·우체국" },
  { code: "071", label: "우체국예금", group: "상호금융·우체국" },
  { code: "064", label: "산림조합", group: "상호금융·우체국" },
  { code: "050", label: "저축은행", group: "상호금융·우체국" },
  // 외국계
  { code: "060", label: "BOA(뱅크오브아메리카)", group: "외국계·기타" },
  { code: "062", label: "중국공상은행", group: "외국계·기타" },
  { code: "055", label: "HSBC", group: "외국계·기타" },
  { code: "003x", label: "직접 입력", group: "외국계·기타" }, // 목록에 없으면 직접 입력
];

export const BANK_GROUPS: string[] = Array.from(new Set(BANK_OPTIONS.map((b) => b.group)));
