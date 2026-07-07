# AccAgent — 법인 회계 자동화 에이전트 플랫폼
## 개발 작업지시서 (VSCode 개발 전용)

> 버전: v1.0.0 | 작성일: 2026-06-22 | 상태: 개발 착수 준비 완료

---

## 📌 목차

1. [프로젝트 개요 및 목표](#1-프로젝트-개요-및-목표)
2. [사업자 관리 도메인 정의](#2-사업자-관리-도메인-정의)
3. [시스템 아키텍처](#3-시스템-아키텍처)
4. [기술 스택 확정](#4-기술-스택-확정)
5. [디렉터리 구조](#5-디렉터리-구조)
6. [데이터베이스 스키마](#6-데이터베이스-스키마)
7. [에이전트 시스템 설계](#7-에이전트-시스템-설계)
8. [API 엔드포인트 명세](#8-api-엔드포인트-명세)
9. [프론트엔드 화면 설계](#9-프론트엔드-화면-설계)
10. [핵심 비즈니스 로직](#10-핵심-비즈니스-로직)
11. [개발 순서 및 스프린트 계획](#11-개발-순서-및-스프린트-계획)
12. [VSCode 환경 설정](#12-vscode-환경-설정)
13. [코딩 컨벤션](#13-코딩-컨벤션)
14. [테스트 전략](#14-테스트-전략)

---

## 1. 프로젝트 개요 및 목표

### 1-1. 핵심 목적

```
관리 대상: 법인 4개 + 간이과세사업자 1개 (총 5개 사업체)
주요 업무: 월별 회계 마감 / 급여 지급 / 사업소득 지급 /
           4대보험 계산 / 분기 부가세 신고 / 연간 재무제표 결산
에이전트: Claude API 직접 등록 + Brain OS API 파견 이원 운영
```

### 1-2. 5개 사업체 프로파일

| ID | 법인명 | 유형 | 주요 업종 | 직원수 | 부가세 유형 |
|----|--------|------|-----------|--------|-------------|
| C001 | ㈜테크솔루션 | 법인 | IT개발 컨설팅 | 12명 | 일반과세 |
| C002 | ㈜디자인웍스 | 법인 | 디자인 컨설팅 | 5명 | 일반과세 |
| C003 | ㈜커머스플러스 | 법인 | 온라인 쇼핑몰 | 4명 | 일반과세 |
| C004 | ㈜이노베이션 | 법인 | IT컨설팅 | 2명 | 일반과세 |
| C005 | 스마트몰 | 간이과세 | 온라인 쇼핑 | 0명(프리랜서) | 간이과세 |

### 1-3. 해결해야 할 핵심 문제

```
[AS-IS] 현재 문제점
- Excel로 분산 관리 → 법인별 파일 충돌
- 세무 마감일 수동 추적 → 누락 위험
- 급여·보험 계산 수작업 → 오류 발생
- 프리랜서 원천세 3.3% 누락 위험
- 통장 내역 수동 분류 → 월 20시간 소요

[TO-BE] 이 플랫폼으로
- 5개 사업체 통합 대시보드
- AI 에이전트가 급여·보험 자동 계산
- 통장 업로드 → AI 자동 분류 → 전표 생성
- 세무 마감일 D-7, D-3, D-1 자동 알림
- 분기별 부가세 / 연간 법인세 초안 자동 생성
```

---

## 2. 사업자 관리 도메인 정의

### 2-1. 월별 정기 업무 체계

```
매월 고정 업무 (법인 4사 공통)
├── [매월 10일] 원천세 신고·납부
│   ├── 근로소득세 (직원 급여)
│   └── 사업소득세 3.3% (프리랜서)
│
├── [매월 15일] 4대보험 고지서 확인
│   ├── 국민연금   : 급여 × 4.5% (직원) + 4.5% (사업주)
│   ├── 건강보험   : 급여 × 3.545% (직원) + 3.545% (사업주)
│   ├── 장기요양   : 건강보험료 × 12.95% (직원+사업주)
│   ├── 고용보험   : 급여 × 0.9% (직원) + 0.9%~(사업주)
│   └── 산재보험   : 업종별 (전액 사업주 부담)
│
├── [매월 25일] 4대보험료 납부
│
└── [말일] 월별 장부 마감
    ├── 전표 확정
    ├── 매출·매입 세금계산서 정리
    └── 손익 현황 보고

분기 업무
├── [1월 25일] 부가세 2기 확정신고
├── [4월 25일] 부가세 1기 예정신고 (법인)
├── [7월 25일] 부가세 1기 확정신고
└── [10월 25일] 부가세 2기 예정신고 (법인)

연간 업무
├── [3월 31일] 법인세 신고 (12월 결산법인)
├── [2월] 연말정산 환급·추징
└── [12월] 결산 마감 · 재무제표 작성
```

### 2-2. 간이과세사업자 (스마트몰) 특이사항

```
부가세: 연 1회 (1월 25일) — 법인과 다름
4대보험: 해당 없음 (직원 없음)
원천세: 프리랜서 사업소득 3.3% 만 해당
지급명세서: 반기별 제출 (1월, 7월)
세금계산서: 발행 불가 (간이과세자)
```

### 2-3. 업종별 회계 특화 항목

#### IT개발/디자인 컨설팅 (C001, C002, C004)
```
매출 인식: 프로젝트 마일스톤 기준
- 계약금 (착수 시)
- 중도금 (중간 납품 시)  
- 잔금 (최종 납품 후)

특화 비용:
- 외주 개발비 (프리랜서 → 3.3% 원천징수)
- 소프트웨어 구독료 (AWS, Adobe, GitHub 등)
- 장비 감가상각

세금계산서: 납품 완료 후 발행 (용역 계산서)
```

#### 온라인 쇼핑몰 (C003, C005)
```
매출 수집:
- 네이버 스마트스토어 정산
- 쿠팡 마켓플레이스 정산
- 자사몰 PG 정산

특화 비용:
- 상품 매입원가 (재고 관리)
- 플랫폼 수수료 (2~10%)
- 물류·배송비
- 반품·교환 처리 비용
- 퍼포먼스 광고비 (네이버·카카오·구글)

재고 평가: 선입선출법 (FIFO)
```

---

## 3. 시스템 아키텍처

### 3-1. 전체 구조도

```
┌─────────────────────────────────────────────────────────┐
│                   클라이언트 레이어                       │
│   Next.js 14 (TypeScript)  +  Tailwind CSS              │
│   - 통합 대시보드 (5개 사업체)                           │
│   - 급여·세금 관리 UI                                    │
│   - 에이전트 채팅 인터페이스                             │
└──────────────────────┬──────────────────────────────────┘
                       │ HTTP / WebSocket
┌──────────────────────▼──────────────────────────────────┐
│                   API 레이어 (FastAPI)                    │
│   /api/v1/companies    /api/v1/payroll                   │
│   /api/v1/tax          /api/v1/agents                    │
│   /api/v1/bank-import  /api/v1/reports                   │
└──────┬──────────────────────────────┬───────────────────┘
       │                              │
┌──────▼──────┐              ┌────────▼────────┐
│  에이전트   │              │   서비스 레이어  │
│  오케스트   │              │                 │
│  레이터     │              │ PayrollService  │
│             │              │ TaxService      │
│ Claude API  │              │ InsuranceService│
│ Brain OS API│              │ BankParser      │
└──────┬──────┘              └────────┬────────┘
       │                              │
┌──────▼──────────────────────────────▼───────────────────┐
│                   데이터 레이어                           │
│   PostgreSQL 15  │  Redis (캐시/세션)  │  파일 스토리지  │
└─────────────────────────────────────────────────────────┘
```

### 3-2. 에이전트 이원화 아키텍처

```
┌──────────────────────────────────────────┐
│         AgentOrchestrator                │
│  - 업무 유형 감지                         │
│  - 적합한 에이전트 라우팅                 │
│  - 결과 수집 및 전표 반영                 │
└─────────────┬────────────────┬───────────┘
              │                │
   ┌──────────▼──────┐  ┌──────▼──────────┐
   │  Claude API     │  │   Brain OS API   │
   │  에이전트        │  │   파견 에이전트   │
   │                 │  │                 │
   │ - 급여계산       │  │ - 세무신고        │
   │ - 통장 분류      │  │ - 재무보고        │
   │ - 4대보험        │  │ - 법규 점검       │
   │ - 원천세 계산    │  │ - 감사 지원       │
   └─────────────────┘  └─────────────────┘
```

---

## 4. 기술 스택 확정

### 백엔드
```
언어/프레임워크 : Python 3.11 + FastAPI 0.109
ORM            : SQLAlchemy 2.0 (async)
DB             : PostgreSQL 15
캐시           : Redis 7
스케줄러        : APScheduler 3.10
AI 클라이언트   : anthropic 0.23 (Claude API)
파일 파싱       : pandas 2.1 + openpyxl 3.1 + pdfplumber 0.10
암호화          : cryptography 41 (개인정보 필드)
인증            : python-jose + passlib[bcrypt]
```

### 프론트엔드
```
프레임워크   : Next.js 14 (App Router)
언어         : TypeScript 5.3
스타일링     : Tailwind CSS 3.4
상태관리     : Zustand 4.5 + TanStack Query 5
폼           : React Hook Form 7 + Zod 3
차트         : Recharts 2.10
파일업로드   : React Dropzone 14
테이블       : TanStack Table 8
날짜         : date-fns 3
```

### 인프라
```
컨테이너 : Docker + Docker Compose
역방향 프록시 : Nginx (프로덕션)
CI/CD : GitHub Actions
```

---

## 5. 디렉터리 구조

### 5-1. 백엔드 (`/backend`)

```
backend/
├── main.py                          # FastAPI 앱 진입점
├── config.py                        # 환경변수 설정 (Pydantic Settings)
├── requirements.txt
│
├── api/
│   ├── deps.py                      # 공통 의존성 (DB세션, 인증)
│   └── v1/
│       ├── __init__.py
│       ├── companies.py             # 사업체 CRUD
│       ├── employees.py             # 직원 관리
│       ├── payroll.py               # 급여 처리
│       ├── insurance.py             # 4대보험
│       ├── tax_invoices.py          # 세금계산서
│       ├── bank_import.py           # 통장·카드 업로드
│       ├── tax_filing.py            # 세무신고
│       ├── reports.py               # 재무제표
│       ├── agents.py                # 에이전트 관리
│       └── chat.py                  # 에이전트 채팅
│
├── agents/
│   ├── __init__.py
│   ├── orchestrator.py              # 에이전트 라우터 (업무 → 에이전트)
│   ├── claude/
│   │   ├── __init__.py
│   │   ├── base_agent.py            # Claude API 기본 클래스
│   │   ├── payroll_agent.py         # 급여 계산 에이전트
│   │   ├── classifier_agent.py      # 통장 내역 분류 에이전트
│   │   └── insurance_agent.py       # 4대보험 계산 에이전트
│   └── brainos/
│       ├── __init__.py
│       ├── base_agent.py            # Brain OS API 기본 클래스
│       ├── tax_agent.py             # 세무신고 에이전트
│       └── report_agent.py          # 재무보고 에이전트
│
├── core/
│   ├── payroll/
│   │   ├── calculator.py            # 급여 계산 엔진
│   │   ├── income_tax.py            # 근로소득세 간이세액표
│   │   └── insurance.py             # 4대보험료 계산기
│   ├── tax/
│   │   ├── vat.py                   # 부가가치세 계산
│   │   ├── withholding.py           # 원천세 계산 (3.3%, 근로소득)
│   │   └── corporate_tax.py         # 법인세 계산
│   ├── bookkeeping/
│   │   ├── journal.py               # 전표 처리 (복식부기)
│   │   └── account_codes.py         # 계정과목 코드 체계
│   └── reporting/
│       ├── income_statement.py      # 손익계산서
│       ├── balance_sheet.py         # 재무상태표
│       └── cash_flow.py             # 현금흐름표
│
├── business_types/
│   ├── __base__.py                  # 업종 베이스 클래스 (추상)
│   ├── registry.py                  # 업종 등록 레지스트리
│   ├── it_consulting/
│   │   ├── __init__.py
│   │   ├── config.py                # 업종 설정
│   │   ├── project_billing.py       # 프로젝트 단계별 청구
│   │   └── freelancer.py            # 프리랜서 원천세 3.3%
│   └── ecommerce/
│       ├── __init__.py
│       ├── config.py
│       ├── platform_sync.py         # 플랫폼 정산 파일 처리
│       └── inventory.py             # 재고 평가 (FIFO)
│
├── parsers/
│   ├── base_parser.py               # 파서 베이스 클래스
│   ├── bank/
│   │   ├── kb_bank.py               # 국민은행 XLS
│   │   ├── shinhan_bank.py          # 신한은행 CSV
│   │   ├── ibk_bank.py              # 기업은행 XLS
│   │   ├── hana_bank.py             # 하나은행 XLS
│   │   └── woori_bank.py            # 우리은행 CSV
│   └── card/
│       ├── shinhan_card.py          # 신한카드 법인
│       ├── kb_card.py               # 국민카드 법인
│       └── bc_card.py               # BC카드 법인
│
├── models/
│   ├── base.py                      # SQLAlchemy Base + 공통 컬럼
│   ├── company.py
│   ├── employee.py
│   ├── payroll.py
│   ├── insurance.py
│   ├── tax_invoice.py
│   ├── journal_entry.py
│   ├── transaction.py
│   ├── ecommerce.py
│   ├── agent.py
│   └── audit_log.py
│
├── schemas/
│   ├── company.py                   # Pydantic 스키마 (API 요청/응답)
│   ├── employee.py
│   ├── payroll.py
│   └── ...
│
├── services/
│   ├── payroll_service.py
│   ├── tax_service.py
│   ├── insurance_service.py
│   ├── bank_import_service.py
│   └── notification_service.py      # 마감일 알림
│
├── scheduler/
│   ├── task_scheduler.py            # APScheduler 설정
│   └── jobs/
│       ├── tax_deadline_alert.py    # 세무 마감 알림 (D-7, D-3, D-1)
│       └── monthly_close.py         # 월별 자동 마감 준비
│
├── database/
│   ├── connection.py                # DB 연결 설정
│   ├── migrations/                  # Alembic 마이그레이션
│   └── seeds/
│       ├── company_types.py         # 업종 기본 데이터
│       └── chart_of_accounts.py     # 계정과목 기본 데이터
│
└── utils/
    ├── encryption.py                # 개인정보 암호화 (주민번호 등)
    ├── date_utils.py                # 한국 세무 날짜 계산
    └── number_utils.py              # 원화 포맷팅
```

### 5-2. 프론트엔드 (`/frontend`)

```
frontend/
├── app/
│   ├── layout.tsx                   # 루트 레이아웃 (사이드바 포함)
│   ├── page.tsx                     # / → /dashboard 리다이렉트
│   ├── dashboard/
│   │   └── page.tsx                 # 통합 대시보드
│   ├── payroll/
│   │   ├── page.tsx                 # 급여 목록
│   │   └── [month]/page.tsx         # 월별 급여 처리
│   ├── employees/
│   │   └── page.tsx
│   ├── tax-invoices/
│   │   └── page.tsx
│   ├── bank-import/
│   │   └── page.tsx                 # 통장·카드 업로드
│   ├── tax-calendar/
│   │   └── page.tsx
│   ├── reports/
│   │   └── page.tsx
│   ├── agents/
│   │   └── page.tsx                 # 에이전트 관리
│   └── chat/
│       └── page.tsx                 # AI 채팅
│
├── components/
│   ├── layout/
│   │   ├── Sidebar.tsx              # 좌측 네비게이션
│   │   ├── TopBar.tsx               # 상단 바 (회사 선택 포함)
│   │   └── CompanySwitcher.tsx      # 5개 사업체 전환
│   ├── dashboard/
│   │   ├── MetricCard.tsx
│   │   ├── DeadlineAlert.tsx        # 세무 마감 경고
│   │   ├── CompanyStatusTable.tsx   # 5사 월별 마감 현황
│   │   └── AgentActivityFeed.tsx
│   ├── payroll/
│   │   ├── PayrollTable.tsx
│   │   ├── InsuranceCalculator.tsx
│   │   └── FreelancerPayment.tsx    # 사업소득 3.3%
│   ├── bank-import/
│   │   ├── FileUploadZone.tsx       # 드래그앤드롭
│   │   ├── BankSelector.tsx         # 은행 선택
│   │   └── ClassificationResult.tsx # AI 분류 결과 검토
│   ├── agents/
│   │   ├── AgentCard.tsx
│   │   ├── AgentRegisterModal.tsx   # Claude API / Brain OS 등록
│   │   └── AgentChat.tsx
│   └── ui/
│       ├── Badge.tsx
│       ├── CompanyTag.tsx           # 법인별 색상 태그
│       └── KRWFormat.tsx            # 원화 포맷 컴포넌트
│
├── lib/
│   ├── api.ts                       # Axios 클라이언트
│   ├── store/
│   │   ├── companyStore.ts          # 현재 선택된 사업체
│   │   └── agentStore.ts
│   └── hooks/
│       ├── useCompany.ts
│       ├── usePayroll.ts
│       └── useTaxCalendar.ts
│
└── constants/
    ├── companies.ts                  # 5개 사업체 상수
    ├── taxRates.ts                   # 세율 상수 (2025~2026)
    └── accountCodes.ts               # 주요 계정과목 코드
```

---

## 6. 데이터베이스 스키마

### 6-1. 핵심 테이블 정의

```sql
-- ==========================================
-- [TABLE 1] 사업체 마스터
-- ==========================================
CREATE TABLE companies (
    id                  SERIAL PRIMARY KEY,
    code                VARCHAR(10)  UNIQUE NOT NULL,   -- 'C001'~'C005'
    name                VARCHAR(200) NOT NULL,
    corp_reg_no         VARCHAR(13),                    -- 법인등록번호
    biz_reg_no          VARCHAR(10)  NOT NULL,          -- 사업자번호
    biz_type            VARCHAR(20)  NOT NULL,          -- 'CORP'(법인) | 'SIMPLIFIED'(간이)
    industry_type       VARCHAR(30)  NOT NULL,          -- 'IT_CONSULTING' | 'ECOMMERCE'
    vat_type            VARCHAR(20)  NOT NULL,          -- 'GENERAL' | 'SIMPLIFIED'
    fiscal_year_end     SMALLINT     DEFAULT 12,        -- 결산월
    representative_name VARCHAR(50),
    address             TEXT,
    is_active           BOOLEAN      DEFAULT true,
    created_at          TIMESTAMPTZ  DEFAULT NOW()
);

-- ==========================================
-- [TABLE 2] 직원
-- ==========================================
CREATE TABLE employees (
    id                  SERIAL PRIMARY KEY,
    company_id          INT NOT NULL REFERENCES companies(id),
    emp_no              VARCHAR(20) UNIQUE NOT NULL,
    name                VARCHAR(50) NOT NULL,
    department          VARCHAR(50),
    position            VARCHAR(50),
    emp_type            VARCHAR(20) NOT NULL,           -- 'FULL_TIME'|'PART_TIME'|'CONTRACT'
    join_date           DATE NOT NULL,
    resign_date         DATE,

    -- 급여 정보
    base_salary         NUMERIC(12,2) NOT NULL,
    meal_allowance      NUMERIC(10,2) DEFAULT 0,
    transport_allowance NUMERIC(10,2) DEFAULT 0,
    other_allowance     NUMERIC(10,2) DEFAULT 0,

    -- 4대보험 가입 여부
    national_pension    BOOLEAN DEFAULT true,
    health_insurance    BOOLEAN DEFAULT true,
    employment_ins      BOOLEAN DEFAULT true,
    accident_ins        BOOLEAN DEFAULT true,

    -- 암호화 저장 필드
    resident_reg_no_enc TEXT,                          -- AES-256 암호화
    bank_code           VARCHAR(10),
    bank_account_enc    TEXT,                          -- AES-256 암호화

    tax_exempt_yn       BOOLEAN DEFAULT false,
    dependents          SMALLINT DEFAULT 1,            -- 부양가족 수 (연말정산)
    is_active           BOOLEAN DEFAULT true,
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- [TABLE 3] 급여 대장
-- ==========================================
CREATE TABLE payroll_records (
    id                  SERIAL PRIMARY KEY,
    company_id          INT NOT NULL REFERENCES companies(id),
    employee_id         INT NOT NULL REFERENCES employees(id),
    pay_year            SMALLINT NOT NULL,
    pay_month           SMALLINT NOT NULL,

    -- 지급 내역
    base_salary         NUMERIC(12,2) DEFAULT 0,
    meal_allowance      NUMERIC(10,2) DEFAULT 0,
    transport_allowance NUMERIC(10,2) DEFAULT 0,
    other_allowance     NUMERIC(10,2) DEFAULT 0,
    overtime_pay        NUMERIC(10,2) DEFAULT 0,
    bonus               NUMERIC(12,2) DEFAULT 0,
    gross_pay           NUMERIC(12,2) NOT NULL,

    -- 공제 내역 (직원 부담)
    income_tax          NUMERIC(10,2) DEFAULT 0,
    local_income_tax    NUMERIC(10,2) DEFAULT 0,       -- 소득세 × 10%
    national_pension_ee NUMERIC(10,2) DEFAULT 0,       -- 4.5%
    health_insurance_ee NUMERIC(10,2) DEFAULT 0,       -- 3.545%
    ltc_insurance_ee    NUMERIC(10,2) DEFAULT 0,       -- 장기요양 (건강보험 × 12.95%)
    employment_ins_ee   NUMERIC(10,2) DEFAULT 0,       -- 0.9%
    total_deduction     NUMERIC(12,2) NOT NULL,
    net_pay             NUMERIC(12,2) NOT NULL,

    -- 사업주 부담 (비용 계상용)
    national_pension_er NUMERIC(10,2) DEFAULT 0,
    health_insurance_er NUMERIC(10,2) DEFAULT 0,
    ltc_insurance_er    NUMERIC(10,2) DEFAULT 0,
    employment_ins_er   NUMERIC(10,2) DEFAULT 0,
    accident_ins_er     NUMERIC(10,2) DEFAULT 0,

    paid_date           DATE,
    status              VARCHAR(20) DEFAULT 'DRAFT',   -- DRAFT|APPROVED|PAID
    journal_entry_id    INT,
    created_by          INT,
    approved_by         INT,
    created_at          TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE (company_id, employee_id, pay_year, pay_month)
);

-- ==========================================
-- [TABLE 4] 프리랜서 / 사업소득 지급
-- ==========================================
CREATE TABLE freelancers (
    id                  SERIAL PRIMARY KEY,
    company_id          INT NOT NULL REFERENCES companies(id),
    name                VARCHAR(50) NOT NULL,
    resident_reg_no_enc TEXT,
    bank_code           VARCHAR(10),
    bank_account_enc    TEXT,
    payment_type        VARCHAR(20) DEFAULT 'BUSINESS', -- 'BUSINESS'(3.3%)|'OTHER'
    is_active           BOOLEAN DEFAULT true
);

CREATE TABLE service_payments (
    id                  SERIAL PRIMARY KEY,
    company_id          INT NOT NULL REFERENCES companies(id),
    freelancer_id       INT NOT NULL REFERENCES freelancers(id),
    payment_year        SMALLINT NOT NULL,
    payment_month       SMALLINT NOT NULL,
    project_name        VARCHAR(200),
    payment_date        DATE NOT NULL,
    gross_amount        NUMERIC(12,2) NOT NULL,
    withholding_rate    NUMERIC(5,2) DEFAULT 3.3,
    withholding_tax     NUMERIC(10,2) NOT NULL,
    net_amount          NUMERIC(12,2) NOT NULL,
    status              VARCHAR(20) DEFAULT 'DRAFT',
    journal_entry_id    INT
);

-- ==========================================
-- [TABLE 5] 계정과목
-- ==========================================
CREATE TABLE chart_of_accounts (
    id              SERIAL PRIMARY KEY,
    company_id      INT REFERENCES companies(id),      -- NULL = 전체 공통
    account_code    VARCHAR(10) NOT NULL,
    account_name    VARCHAR(100) NOT NULL,
    account_type    VARCHAR(20) NOT NULL,              -- ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE
    parent_code     VARCHAR(10),
    is_system       BOOLEAN DEFAULT false,
    is_active       BOOLEAN DEFAULT true
);

-- ==========================================
-- [TABLE 6] 전표 (복식부기)
-- ==========================================
CREATE TABLE journal_entries (
    id              SERIAL PRIMARY KEY,
    company_id      INT NOT NULL REFERENCES companies(id),
    entry_no        VARCHAR(20) UNIQUE NOT NULL,
    entry_date      DATE NOT NULL,
    description     VARCHAR(500),
    entry_type      VARCHAR(30),                       -- PAYROLL|SALES|PURCHASE|TAX|BANK
    source_type     VARCHAR(30),                       -- 전표 생성 원천
    source_id       INT,
    status          VARCHAR(20) DEFAULT 'DRAFT',
    created_by      INT,
    approved_by     INT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE journal_entry_lines (
    id              SERIAL PRIMARY KEY,
    entry_id        INT NOT NULL REFERENCES journal_entries(id),
    line_no         SMALLINT NOT NULL,
    account_code    VARCHAR(10) NOT NULL,
    account_name    VARCHAR(100) NOT NULL,
    debit           NUMERIC(15,2) DEFAULT 0,
    credit          NUMERIC(15,2) DEFAULT 0,
    description     VARCHAR(200)
);

-- ==========================================
-- [TABLE 7] 세금계산서
-- ==========================================
CREATE TABLE tax_invoices (
    id                  SERIAL PRIMARY KEY,
    company_id          INT NOT NULL REFERENCES companies(id),
    invoice_no          VARCHAR(24),                   -- 국세청 승인번호 (24자리)
    invoice_type        VARCHAR(10) NOT NULL,          -- 'ISSUE'(발행)|'RECEIVE'(수취)
    trade_type          VARCHAR(10) DEFAULT 'TAXABLE', -- TAXABLE|ZERO|EXEMPT
    issue_date          DATE NOT NULL,
    supply_amount       NUMERIC(15,2) NOT NULL,
    tax_amount          NUMERIC(15,2) NOT NULL,
    total_amount        NUMERIC(15,2) NOT NULL,
    counterpart_biz_no  VARCHAR(10),
    counterpart_name    VARCHAR(100),
    items               JSONB,
    journal_entry_id    INT,
    status              VARCHAR(20) DEFAULT 'DRAFT'
);

-- ==========================================
-- [TABLE 8] 통장·카드 거래 내역
-- ==========================================
CREATE TABLE bank_transactions (
    id              SERIAL PRIMARY KEY,
    company_id      INT NOT NULL REFERENCES companies(id),
    bank_code       VARCHAR(20) NOT NULL,              -- 'KB'|'SHINHAN'|'IBK' 등
    account_no      VARCHAR(30),
    transaction_date DATE NOT NULL,
    value_date      DATE,
    description     VARCHAR(500),
    debit           NUMERIC(15,2) DEFAULT 0,
    credit          NUMERIC(15,2) DEFAULT 0,
    balance         NUMERIC(15,2),
    raw_data        JSONB,                             -- 원본 데이터

    -- AI 분류 결과
    ai_account_code VARCHAR(10),
    ai_account_name VARCHAR(100),
    ai_confidence   NUMERIC(5,2),
    ai_note         TEXT,

    -- 사용자 최종 확인
    confirmed_account_code VARCHAR(10),
    is_confirmed    BOOLEAN DEFAULT false,
    journal_entry_id INT,
    import_batch_id INT,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- [TABLE 9] 쇼핑몰 플랫폼 정산
-- ==========================================
CREATE TABLE ecommerce_settlements (
    id              SERIAL PRIMARY KEY,
    company_id      INT NOT NULL REFERENCES companies(id),
    platform        VARCHAR(30) NOT NULL,              -- 'NAVER'|'COUPANG'|'SELFMALL'
    settlement_date DATE NOT NULL,
    period_start    DATE,
    period_end      DATE,
    gross_sales     NUMERIC(15,2) DEFAULT 0,
    platform_fee    NUMERIC(10,2) DEFAULT 0,
    shipping_fee    NUMERIC(10,2) DEFAULT 0,
    refund_amount   NUMERIC(10,2) DEFAULT 0,
    vat_amount      NUMERIC(10,2) DEFAULT 0,
    net_amount      NUMERIC(15,2) NOT NULL,
    raw_data        JSONB,
    journal_entry_id INT
);

-- ==========================================
-- [TABLE 10] 세무신고 일정
-- ==========================================
CREATE TABLE tax_schedules (
    id              SERIAL PRIMARY KEY,
    company_id      INT REFERENCES companies(id),      -- NULL = 전체 공통
    schedule_type   VARCHAR(50) NOT NULL,
    -- VAT_PRELIM_1 | VAT_FINAL_1 | VAT_PRELIM_2 | VAT_FINAL_2
    -- WITHHOLDING | INSURANCE | CORP_TAX | INCOME_STATEMENT
    tax_year        SMALLINT NOT NULL,
    period_start    DATE,
    period_end      DATE,
    due_date        DATE NOT NULL,
    estimated_amount NUMERIC(15,2),
    actual_amount   NUMERIC(15,2),
    status          VARCHAR(20) DEFAULT 'PENDING',     -- PENDING|FILED|PAID|OVERDUE
    filed_date      DATE,
    agent_id        INT,
    notes           TEXT
);

-- ==========================================
-- [TABLE 11] 에이전트 등록
-- ==========================================
CREATE TABLE agents (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL,
    agent_type      VARCHAR(20) NOT NULL,              -- 'CLAUDE_API'|'BRAIN_OS'
    api_endpoint    TEXT,
    api_key_enc     TEXT,                              -- 암호화 저장
    model_name      VARCHAR(100),
    capabilities    JSONB,                             -- 처리 가능 업무 목록
    config          JSONB,                             -- 추가 설정
    is_active       BOOLEAN DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ==========================================
-- [TABLE 12] 감사 로그 (법적 요건)
-- ==========================================
CREATE TABLE audit_logs (
    id              BIGSERIAL PRIMARY KEY,
    company_id      INT REFERENCES companies(id),
    user_id         INT,
    agent_id        INT,
    action          VARCHAR(50) NOT NULL,              -- CREATE|UPDATE|DELETE|APPROVE
    table_name      VARCHAR(50) NOT NULL,
    record_id       INT,
    old_value       JSONB,
    new_value       JSONB,
    ip_address      INET,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 7. 에이전트 시스템 설계

### 7-1. Claude API 에이전트 Tool 정의

```python
# agents/claude/tools.py

PAYROLL_TOOLS = [
    {
        "name": "calculate_gross_pay",
        "description": "직원의 월 총지급액 계산 (기본급 + 수당)",
        "input_schema": {
            "type": "object",
            "properties": {
                "base_salary": {"type": "number", "description": "기본급"},
                "meal_allowance": {"type": "number", "description": "식대"},
                "transport_allowance": {"type": "number", "description": "교통비"},
                "overtime_hours": {"type": "number", "description": "초과근무시간"}
            },
            "required": ["base_salary"]
        }
    },
    {
        "name": "calculate_income_tax",
        "description": "근로소득 간이세액표 기반 원천징수세액 계산",
        "input_schema": {
            "type": "object",
            "properties": {
                "monthly_pay": {"type": "number"},
                "dependents": {"type": "integer", "description": "부양가족 수"}
            },
            "required": ["monthly_pay", "dependents"]
        }
    },
    {
        "name": "calculate_4_insurance",
        "description": "4대보험료 계산 (직원 부담 + 사업주 부담)",
        "input_schema": {
            "type": "object",
            "properties": {
                "monthly_pay": {"type": "number"},
                "insurance_types": {
                    "type": "array",
                    "items": {"enum": ["PENSION","HEALTH","EMPLOYMENT","ACCIDENT"]}
                },
                "industry_accident_rate": {"type": "number", "description": "산재보험 업종별 요율"}
            },
            "required": ["monthly_pay"]
        }
    },
    {
        "name": "save_payroll_record",
        "description": "계산된 급여 내역을 DB에 저장하고 전표 생성",
        "input_schema": {
            "type": "object",
            "properties": {
                "company_id": {"type": "integer"},
                "employee_id": {"type": "integer"},
                "pay_year": {"type": "integer"},
                "pay_month": {"type": "integer"},
                "payroll_data": {"type": "object"}
            },
            "required": ["company_id", "employee_id", "pay_year", "pay_month", "payroll_data"]
        }
    }
]

BANK_CLASSIFIER_TOOLS = [
    {
        "name": "classify_transaction",
        "description": "통장 거래 내역을 계정과목으로 분류",
        "input_schema": {
            "type": "object",
            "properties": {
                "description": {"type": "string", "description": "거래 적요"},
                "amount": {"type": "number"},
                "is_debit": {"type": "boolean"},
                "company_industry": {"type": "string"}
            },
            "required": ["description", "amount", "is_debit"]
        }
    },
    {
        "name": "flag_review_required",
        "description": "검토 필요 거래 플래그 설정 (프리랜서 의심, 고액 거래 등)",
        "input_schema": {
            "type": "object",
            "properties": {
                "transaction_id": {"type": "integer"},
                "reason": {"type": "string"},
                "alert_type": {"enum": ["FREELANCER_TAX","DUPLICATE","LARGE_AMOUNT","UNKNOWN"]}
            },
            "required": ["transaction_id", "reason", "alert_type"]
        }
    }
]
```

### 7-2. Brain OS API 연동 설계

```python
# agents/brainos/base_agent.py

class BrainOSAgent:
    """
    Brain OS에서 파견받은 전문 에이전트 인터페이스
    Brain OS API를 통해 세무신고, 재무보고 등 전문 업무 처리
    """
    
    BASE_URL = settings.BRAIN_OS_API_URL
    
    async def dispatch_task(self, task_type: str, payload: dict) -> dict:
        """Brain OS에 업무 파견 요청"""
        headers = {
            "Authorization": f"Bearer {settings.BRAIN_OS_API_KEY}",
            "X-Agent-Type": task_type,
            "Content-Type": "application/json"
        }
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.BASE_URL}/v1/tasks",
                json={
                    "task_type": task_type,    # 'TAX_FILING' | 'FINANCIAL_REPORT'
                    "company_data": payload,
                    "callback_url": settings.CALLBACK_URL
                },
                headers=headers
            )
        return response.json()
    
    async def get_task_status(self, task_id: str) -> dict:
        """파견 업무 진행상황 조회"""
        ...
    
    async def receive_result(self, task_id: str) -> dict:
        """완료된 업무 결과 수신"""
        ...
```

---

## 8. API 엔드포인트 명세

### 8-1. 사업체 관리

```
GET    /api/v1/companies                    모든 사업체 목록
GET    /api/v1/companies/{id}               사업체 상세
GET    /api/v1/companies/{id}/dashboard     사업체별 대시보드 데이터
GET    /api/v1/companies/summary            전체 합산 현황
```

### 8-2. 급여 관리

```
GET    /api/v1/payroll?company_id=&year=&month=     급여 목록
POST   /api/v1/payroll/calculate                    AI 급여 자동 계산
POST   /api/v1/payroll/approve                      급여 확정
POST   /api/v1/payroll/generate-slips               급여명세서 생성 (PDF)
GET    /api/v1/payroll/withholding-tax              원천세 집계
GET    /api/v1/payroll/insurance-summary            4대보험 납부 내역
POST   /api/v1/service-payments                     사업소득(프리랜서) 지급
GET    /api/v1/service-payments/withholding          사업소득 원천세 집계
```

### 8-3. 통장·카드 업로드

```
POST   /api/v1/bank-import/upload           파일 업로드 (multipart)
POST   /api/v1/bank-import/classify         AI 자동 분류 실행
GET    /api/v1/bank-import/{batch_id}       분류 결과 조회
PATCH  /api/v1/bank-import/{tx_id}/confirm  거래 분류 확정
POST   /api/v1/bank-import/{batch_id}/apply 전표 반영

Request (upload):
{
  "company_id": 1,
  "bank_code": "KB",
  "account_type": "BANK",  // BANK | CARD
  "file": <multipart>
}

Response (classify):
{
  "batch_id": 42,
  "total": 47,
  "auto_classified": 39,
  "review_required": 6,
  "unclassified": 2,
  "transactions": [
    {
      "id": 101,
      "description": "AWS KOREA",
      "amount": 330000,
      "is_debit": true,
      "ai_account_code": "8120",
      "ai_account_name": "소프트웨어이용료",
      "ai_confidence": 0.97,
      "review_flag": null
    }
  ]
}
```

### 8-4. 세무신고 일정

```
GET    /api/v1/tax-schedules?year=          연간 신고 일정
GET    /api/v1/tax-schedules/upcoming       임박한 신고 (D-30 이내)
GET    /api/v1/tax-schedules/alerts         D-7 이내 긴급 알림
POST   /api/v1/tax-schedules/{id}/file      신고 완료 처리
```

### 8-5. 에이전트

```
GET    /api/v1/agents                       등록 에이전트 목록
POST   /api/v1/agents                       에이전트 등록 (Claude/BrainOS)
DELETE /api/v1/agents/{id}                  에이전트 해제
GET    /api/v1/agents/{id}/activity         에이전트 활동 이력
POST   /api/v1/agents/chat                  에이전트 채팅 (SSE 스트리밍)
POST   /api/v1/agents/dispatch              Brain OS 업무 파견

Request (agents/chat):
{
  "company_id": 1,
  "message": "6월 급여 계산해줘",
  "agent_id": 1,
  "context": { "month": "2026-06" }
}
```

### 8-6. 재무제표

```
GET    /api/v1/reports/income-statement?company_id=&year=&month=
GET    /api/v1/reports/balance-sheet?company_id=&date=
GET    /api/v1/reports/consolidated          5개 사업체 합산 보고서
POST   /api/v1/reports/generate-pdf          PDF 생성
```

---

## 9. 프론트엔드 화면 설계

### 9-1. 디자인 시스템

```
색상 체계
├── 사이드바 배경: #0f172a (slate-900)
├── 주요 강조색:   #4f46e5 (indigo-600)
├── 법인1 태그:   #ede9fe / #5b21b6  (보라)
├── 법인2 태그:   #dbeafe / #1d4ed8  (파랑)
├── 법인3 태그:   #dcfce7 / #166534  (초록)
├── 법인4 태그:   #fef3c7 / #92400e  (노랑)
└── 간이과세 태그: #fce7f3 / #9d174d  (핑크)

상태 뱃지
├── 완료:    bg-green-50  / text-green-700
├── 진행중:  bg-yellow-50 / text-yellow-700
├── 긴급:    bg-red-50    / text-red-700
├── 예정:    bg-gray-50   / text-gray-600
└── 정보:    bg-blue-50   / text-blue-700

타이포그래피
├── 사이드바 메뉴: 13px / weight 400
├── 페이지 타이틀: 16px / weight 500
├── 섹션 레이블:   11px / weight 500 / uppercase
├── 테이블 헤더:   11px / weight 500 / text-secondary
├── 테이블 본문:   12px / weight 400
└── 메트릭 값:     22px / weight 500
```

### 9-2. 컴포넌트 명세

#### CompanySwitcher (최상단 고정)
```tsx
// 선택된 사업체에 따라 모든 데이터 필터링
const companies = [
  { id: 'all', name: '전체 현황', icon: '📊' },
  { id: 'C001', name: '㈜테크솔루션', color: 'corp1' },
  { id: 'C002', name: '㈜디자인웍스', color: 'corp2' },
  { id: 'C003', name: '㈜커머스플러스', color: 'corp3' },
  { id: 'C004', name: '㈜이노베이션', color: 'corp4' },
  { id: 'C005', name: '스마트몰', color: 'simple', type: 'simplified' },
]
```

#### DeadlineAlert (대시보드 필수)
```tsx
// D-3 이내: 빨간색 | D-7 이내: 주황색 | 그 외: 인디고
interface Deadline {
  dueDate: string
  scheduleType: string
  companies: string[]
  estimatedAmount: number
  daysLeft: number
  agentId?: number
}
```

#### BankClassificationResult (검토 UI)
```tsx
// 분류 결과 표에서 수정 가능
// - 계정과목 드롭다운 직접 수정
// - 수정 시 학습 패턴 저장
// - '모두 확인' 버튼으로 일괄 승인
```

---

## 10. 핵심 비즈니스 로직

### 10-1. 4대보험료 계산 (2025~2026 기준)

```python
# core/payroll/insurance.py

INSURANCE_RATES_2026 = {
    "NATIONAL_PENSION": {
        "employee": 0.045,    # 4.5%
        "employer": 0.045,    # 4.5%
        "min_base": 370000,   # 최저 기준소득월액
        "max_base": 6170000   # 최고 기준소득월액
    },
    "HEALTH_INSURANCE": {
        "employee": 0.03545,  # 3.545%
        "employer": 0.03545,
        "ltc_rate": 0.1295    # 장기요양: 건강보험료 × 12.95%
    },
    "EMPLOYMENT_INSURANCE": {
        "employee": 0.009,    # 0.9%
        "employer": 0.009,    # 기본 (150인 미만 사업장)
    },
    "ACCIDENT_INSURANCE": {
        # 업종별 상이 — DB에서 조회
        "it_service": 0.007,  # IT서비스업 0.7%
        "retail": 0.009,      # 소매업 0.9%
    }
}

def calculate_insurance(monthly_pay: float, company_type: str) -> dict:
    base = min(max(monthly_pay, RATES["NATIONAL_PENSION"]["min_base"]),
               RATES["NATIONAL_PENSION"]["max_base"])
    
    pension_ee = round(base * 0.045 / 10) * 10      # 10원 단위 절사
    health_ee  = round(monthly_pay * 0.03545 / 10) * 10
    ltc_ee     = round(health_ee * 0.1295 / 10) * 10
    employ_ee  = round(monthly_pay * 0.009 / 10) * 10
    
    return {
        "employee": {
            "national_pension": pension_ee,
            "health_insurance": health_ee,
            "ltc_insurance":    ltc_ee,
            "employment_ins":   employ_ee,
            "total": pension_ee + health_ee + ltc_ee + employ_ee
        },
        "employer": {
            "national_pension": pension_ee,  # 동일
            "health_insurance": health_ee,
            "ltc_insurance":    ltc_ee,
            "employment_ins":   round(monthly_pay * 0.009 / 10) * 10,
            "accident_ins":     round(monthly_pay * get_accident_rate(company_type) / 10) * 10
        }
    }
```

### 10-2. 원천세 계산 (사업소득 3.3%)

```python
# core/tax/withholding.py

def calculate_business_income_withholding(gross_amount: float) -> dict:
    """
    사업소득 원천징수 (프리랜서)
    소득세: 3% | 지방소득세: 0.3% | 합계: 3.3%
    """
    income_tax       = round(gross_amount * 0.03)
    local_income_tax = round(income_tax * 0.1)     # 소득세의 10%
    total_withholding = income_tax + local_income_tax
    net_amount       = gross_amount - total_withholding
    
    return {
        "gross_amount": gross_amount,
        "income_tax": income_tax,
        "local_income_tax": local_income_tax,
        "total_withholding": total_withholding,
        "net_amount": net_amount,
        "withholding_rate": 3.3
    }
```

### 10-3. 세무 마감일 자동 생성

```python
# scheduler/jobs/tax_deadline_alert.py

TAX_SCHEDULE_TEMPLATE = [
    # (월, 일, 유형, 대상, 설명)
    (1,  25, "VAT_FINAL_2",    ["CORP","SIMPLIFIED"], "부가세 2기 확정신고"),
    (2,  10, "WITHHOLDING",    ["CORP"],              "1월분 원천세 신고·납부"),
    (3,  10, "WITHHOLDING",    ["CORP"],              "2월분 원천세 신고·납부"),
    (3,  31, "CORP_TAX",       ["CORP"],              "법인세 신고·납부"),
    (4,  10, "WITHHOLDING",    ["CORP"],              "3월분 원천세 신고·납부"),
    (4,  25, "VAT_PRELIM_1",   ["CORP"],              "부가세 1기 예정신고"),
    (7,  10, "WITHHOLDING",    ["CORP"],              "6월분 원천세 신고·납부"),
    (7,  25, "VAT_FINAL_1",    ["CORP","SIMPLIFIED"], "부가세 1기 확정신고"),
    (10, 10, "WITHHOLDING",    ["CORP"],              "9월분 원천세 신고·납부"),
    (10, 25, "VAT_PRELIM_2",   ["CORP"],              "부가세 2기 예정신고"),
]

# D-7, D-3, D-1 알림 발송
ALERT_DAYS = [7, 3, 1]
```

### 10-4. 통장 분류 AI 프롬프트

```python
# agents/claude/classifier_agent.py

SYSTEM_PROMPT = """
당신은 한국 법인 회계 전문가입니다.
통장 거래 내역을 분석하여 적절한 계정과목으로 분류하세요.

회사 업종: {industry_type}
사업자 유형: {biz_type}

분류 규칙:
1. 개인 이름 + 100만원 이상 출금 → 외주용역비 의심, 원천세 확인 요청
2. AWS/Azure/GCP → 소프트웨어이용료 (통신비)
3. 네이버/쿠팡 정산 → 상품매출 (매출액)
4. 카드대금 → 미지급금상환
5. 국민연금/건강보험 → 4대보험료

반드시 JSON 형식으로 응답:
{
  "account_code": "계정과목 코드",
  "account_name": "계정과목명",
  "confidence": 0.0~1.0,
  "review_required": true/false,
  "review_reason": "검토 필요 사유 (있는 경우)",
  "tax_note": "세금 관련 특이사항 (있는 경우)"
}
"""
```

---

## 11. 개발 순서 및 스프린트 계획

### Sprint 1 (1~2주차): 기반 구축

```
✅ Task 1-1: 프로젝트 초기 세팅
  - 폴더 구조 생성
  - FastAPI 앱 뼈대
  - PostgreSQL 연결 (SQLAlchemy async)
  - Alembic 마이그레이션 설정
  - .env 설정

✅ Task 1-2: DB 스키마 구현
  - 전체 테이블 생성 (위 스키마 적용)
  - 기본 데이터 시드 (계정과목, 업종, 5개 사업체)
  - 인덱스 최적화

✅ Task 1-3: 인증 시스템
  - JWT 기반 로그인
  - 사용자 권한 체계 (관리자 / 담당자)

✅ Task 1-4: 사업체·직원 CRUD API
  - GET/POST/PUT/DELETE /companies
  - GET/POST/PUT /employees
  - 기본 Pydantic 스키마

예상 산출물: 서버 실행 + DB + 기본 API
```

### Sprint 2 (3~4주차): 급여·보험 엔진

```
✅ Task 2-1: 급여 계산 엔진
  - 2026년 간이세액표 구현
  - 4대보험료 자동 계산
  - 사업소득 원천세 3.3%

✅ Task 2-2: 급여 API 완성
  - POST /payroll/calculate (전 직원 일괄)
  - POST /payroll/approve
  - GET /payroll/withholding-tax

✅ Task 2-3: Claude 급여 에이전트
  - Tool Use 구현
  - 급여 계산 → 전표 자동 생성

✅ Task 2-4: 프론트 급여 화면
  - PayrollTable 컴포넌트
  - InsuranceCalculator 컴포넌트
  - FreelancerPayment 컴포넌트

예상 산출물: 급여 계산 전체 자동화
```

### Sprint 3 (5~6주차): 통장 분류·세금계산서

```
✅ Task 3-1: 은행별 파서 구현
  - 국민·신한·기업·하나·우리 은행 XLS/CSV 파서
  - 법인카드 파서

✅ Task 3-2: AI 분류 에이전트
  - Claude API Tool Use 구현
  - 분류 결과 DB 저장
  - 학습 패턴 누적

✅ Task 3-3: 통장 업로드 API + UI
  - POST /bank-import/upload
  - POST /bank-import/classify
  - FileUploadZone 컴포넌트
  - ClassificationResult 컴포넌트

✅ Task 3-4: 세금계산서 관리
  - 매출·매입 세금계산서 CRUD
  - 미발행 경고 로직

예상 산출물: 통장 업로드 → AI 분류 → 전표 생성
```

### Sprint 4 (7~8주차): 세무·보고 자동화

```
✅ Task 4-1: 세무 캘린더
  - 연간 신고 일정 자동 생성
  - D-7, D-3, D-1 알림 (APScheduler)
  - Brain OS 세무신고 에이전트 연동

✅ Task 4-2: 재무제표
  - 손익계산서 생성 로직
  - 재무상태표 생성 로직
  - 5개 사업체 합산 보고서
  - PDF 출력

✅ Task 4-3: 대시보드 완성
  - 5개 사업체 통합 현황
  - 실시간 마감일 카운트다운
  - 에이전트 활동 피드

✅ Task 4-4: 에이전트 관리 UI
  - Claude API 에이전트 등록
  - Brain OS 파견 에이전트 관리
  - 채팅 인터페이스 (SSE 스트리밍)

예상 산출물: 전체 기능 동작하는 MVP
```

---

## 12. VSCode 환경 설정

### 12-1. 필수 확장 프로그램 목록

```json
// .vscode/extensions.json
{
  "recommendations": [
    "ms-python.python",
    "ms-python.black-formatter",
    "ms-python.pylint",
    "bradlc.vscode-tailwindcss",
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "cweijan.vscode-postgresql-client2",
    "mikestead.dotenv",
    "humao.rest-client",
    "eamodio.gitlens",
    "ms-azuretools.vscode-docker"
  ]
}
```

### 12-2. launch.json (디버깅)

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "🐍 Backend (FastAPI)",
      "type": "python",
      "request": "launch",
      "module": "uvicorn",
      "args": ["main:app", "--reload", "--port", "8000"],
      "cwd": "${workspaceFolder}/backend",
      "env": {"PYTHONPATH": "${workspaceFolder}/backend"}
    },
    {
      "name": "🌐 Frontend (Next.js)",
      "type": "node",
      "request": "launch",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "cwd": "${workspaceFolder}/frontend"
    }
  ],
  "compounds": [
    {
      "name": "🚀 전체 실행",
      "configurations": ["🐍 Backend (FastAPI)", "🌐 Frontend (Next.js)"]
    }
  ]
}
```

### 12-3. tasks.json

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "🗄️ DB 마이그레이션 실행",
      "type": "shell",
      "command": "cd backend && source venv/bin/activate && alembic upgrade head"
    },
    {
      "label": "🌱 기본 데이터 시드",
      "type": "shell",
      "command": "cd backend && source venv/bin/activate && python -m database.seeds.run_all"
    },
    {
      "label": "🧪 백엔드 테스트",
      "type": "shell",
      "command": "cd backend && source venv/bin/activate && pytest tests/ -v --cov"
    },
    {
      "label": "🐳 Docker 전체 실행",
      "type": "shell",
      "command": "docker-compose up -d"
    }
  ]
}
```

### 12-4. settings.json

```json
{
  "python.defaultInterpreterPath": "${workspaceFolder}/backend/venv/bin/python",
  "editor.formatOnSave": true,
  "[python]": { "editor.defaultFormatter": "ms-python.black-formatter" },
  "[typescript]": { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "[typescriptreact]": { "editor.defaultFormatter": "esbenp.prettier-vscode" },
  "python.analysis.extraPaths": ["${workspaceFolder}/backend"],
  "files.exclude": { "**/__pycache__": true, "**/node_modules": true }
}
```

---

## 13. 코딩 컨벤션

### Python (백엔드)

```python
# 파일명: snake_case
# 클래스명: PascalCase
# 함수/변수: snake_case
# 상수: UPPER_SNAKE_CASE

# API 함수 네이밍 패턴
async def get_payroll_list(...)      # 목록 조회
async def get_payroll_detail(...)    # 단건 조회
async def create_payroll(...)        # 생성
async def update_payroll(...)        # 수정
async def approve_payroll(...)       # 승인 (상태 변경)
async def calculate_payroll(...)     # 계산 (비즈니스 로직)

# 금액 필드: 항상 Decimal/float, 절사는 round()
# 날짜: date 타입 (datetime 아님, 시간 불필요 시)
# 암호화 필드: 컬럼명 끝에 _enc 접미사
```

### TypeScript (프론트엔드)

```typescript
// 컴포넌트: PascalCase.tsx
// 훅: use*.ts (camelCase)
// 유틸: camelCase.ts
// 상수: UPPER_SNAKE_CASE

// 금액 포맷 유틸 (반드시 사용)
const formatKRW = (amount: number) =>
  new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(amount)

// 날짜 포맷
const formatDate = (date: string) =>
  new Date(date).toLocaleDateString('ko-KR')

// API 호출: TanStack Query 사용 (직접 fetch 금지)
const { data } = useQuery({
  queryKey: ['payroll', companyId, year, month],
  queryFn: () => api.get(`/payroll?company_id=${companyId}&year=${year}&month=${month}`)
})
```

---

## 14. 테스트 전략

### 백엔드 핵심 테스트 케이스

```python
# tests/test_payroll.py
def test_insurance_calculation():
    result = calculate_insurance(3_000_000, "IT_SERVICE")
    assert result["employee"]["national_pension"] == 135_000  # 3,000,000 × 4.5%
    assert result["employee"]["health_insurance"] == 106_350  # 3,000,000 × 3.545%

# tests/test_withholding.py
def test_business_income_withholding():
    result = calculate_business_income_withholding(1_000_000)
    assert result["income_tax"] == 30_000       # 1,000,000 × 3%
    assert result["local_income_tax"] == 3_000  # 30,000 × 10%
    assert result["net_amount"] == 967_000

# tests/test_parsers.py
def test_kb_bank_parser(sample_kb_file):
    transactions = KBBankParser().parse(sample_kb_file)
    assert len(transactions) > 0
    assert all(t.transaction_date is not None for t in transactions)
```

---

## ✅ 개발 시작 체크리스트

```
[ ] .env 파일 설정 (ANTHROPIC_API_KEY, DB 정보)
[ ] PostgreSQL DB + 사용자 생성
[ ] Python 가상환경 생성 및 패키지 설치
[ ] Alembic 마이그레이션 실행
[ ] 기본 데이터 시드 실행 (5개 사업체, 계정과목)
[ ] FastAPI 서버 실행 확인 (localhost:8000/docs)
[ ] Next.js 설치 및 실행 (localhost:3000)
[ ] VSCode launch.json으로 F5 디버깅 확인
[ ] Sprint 1 Task 1-1 시작
```

---

*이 문서를 기반으로 VSCode에서 각 Sprint Task를 순서대로 진행하세요.*
*각 Task 시작 전 해당 섹션을 다시 참조하여 명세와 일치하는지 확인하세요.*
