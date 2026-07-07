# AccAgent Frontend (Next.js 14)

법인 회계 자동화 플랫폼의 프론트엔드. App Router + TypeScript + Tailwind.

## 스택
- Next.js 14 (App Router) / React 18 / TypeScript
- Tailwind CSS 3
- Zustand (사업체 선택 상태)
- TanStack Query 5 / TanStack Table 8
- axios (API 클라이언트) / date-fns / react-hook-form + zod

## 실행
```bash
npm install
npm run dev   # http://localhost:3000  (→ /payroll 리다이렉트)
```
백엔드(`http://localhost:8000`)가 함께 떠 있어야 데이터를 불러옵니다.

## 환경변수 (`.env.local`)
```
NEXT_PUBLIC_API_BASE=http://localhost:8000/api/v1
```

## 인증 (임시)
로그인 페이지는 후속 Task. 현재는 `localStorage.access_token` 에 JWT를 넣으면
API 호출에 Bearer 로 첨부됩니다(개발용). 토큰 없으면 화면은 빈 상태로 렌더됩니다.

## 구현된 화면
- `/payroll` — 급여 대장(PayrollTable) + 4대보험 계산기 + 사업소득 3.3% 미리보기
- 좌측 Sidebar / 상단 CompanySwitcher(5개 사업체)

## 다음 단계
- 로그인 페이지 / 보호 라우팅
- 대시보드, 통장 업로드, 에이전트 채팅 등 나머지 화면
