# AccAgent — Sprint 작업 보드

> 이 파일을 VSCode에서 열고 각 Task를 체크하며 진행하세요.

---

## 🔴 Sprint 1: 기반 구축 (1~2주차)

### Task 1-1: 프로젝트 초기 세팅 ✅ (2026-06-22 완료)
- [x] `/backend` 폴더 생성 및 Python 가상환경 (venv)
- [x] `pip install -r requirements.txt` (Python 3.14 호환 최신 버전)
- [x] `FastAPI` + `uvicorn` 앱 뼈대 (`main.py`)
- [x] `config.py` — Pydantic Settings (.env 연동)
- [x] `database/connection.py` — SQLAlchemy async 엔진
- [x] `alembic init` 및 `alembic.ini` 설정 (async env.py, 초기 마이그레이션 적용 완료)
- [~] `/frontend` Next.js 14 생성 — 폴더 + placeholder만 (full 스캐폴딩은 다음 단계)
- [x] `.vscode/launch.json`, `settings.json`, `tasks.json` 생성 (+ extensions.json)
- [x] `.env` 파일 작성 (ANTHROPIC_API_KEY, DB 정보 입력)
- [x] `docker-compose.yml` — PostgreSQL 15(5433) + Redis 7(6380) 기동·검증

### Task 1-2: DB 스키마 구현 ✅ (2026-06-22 완료)
- [x] `models/base.py` — SQLAlchemy Base + 공통 믹스인 (Task 1-1에서 생성)
- [x] `models/company.py` — companies 테이블
- [x] `models/employee.py` — employees 테이블
- [x] `models/payroll.py` — payroll_records 테이블
- [~] ~~`models/insurance.py`~~ — §6 스키마에 별도 테이블 없음. 4대보험은 payroll_records 컬럼에 저장 (계산 로직은 Sprint 2)
- [x] `models/journal_entry.py` — journal_entries + lines
- [x] `models/tax_invoice.py`
- [x] `models/transaction.py` — bank_transactions
- [x] `models/ecommerce.py` — ecommerce_settlements
- [x] `models/agent.py` — agents
- [x] `models/audit_log.py`
- [x] `models/freelancer.py` — freelancers + service_payments (추가)
- [x] `models/account.py` — chart_of_accounts (추가)
- [x] `models/tax_schedule.py` — tax_schedules (추가)
- [x] `alembic revision --autogenerate` 실행 (b00d4aa881ea, 14개 테이블)
- [x] `alembic upgrade head` 실행
- [x] `database/seeds/` — 5개 사업체(C001~C005) + 계정과목 42개 (멱등 run_all.py)

### Task 1-3: 인증 시스템 ✅ (2026-06-22 완료)
- [x] `models/user.py` — users 테이블 (마이그레이션 18a84d72cd53)
- [x] JWT 토큰 발급 (`POST /api/v1/auth/login`, OAuth2 password flow)
- [x] `api/deps.py` — `get_current_user` + `require_roles()` 의존성
- [x] 역할 체계: ADMIN / MANAGER (401/403 검증 완료)
- [x] `core/security.py` — bcrypt 해싱(pwdlib) + JWT(PyJWT). ※python-jose/passlib 대체
- [x] `schemas/user.py`, `schemas/token.py` — Pydantic 스키마
- [x] `api/v1/auth.py` — login / me / users(ADMIN 전용)
- [x] 초기 관리자 시드 (admin@accagent.com, run_all.py)

### Task 1-4: 사업체·직원 기본 API ✅ (2026-06-22 완료)
- [x] `api/v1/companies.py` — GET(목록/상세)/POST/PUT/DELETE(소프트) 구현
- [x] `api/v1/employees.py` — GET(목록/상세)/POST/PUT 구현
- [x] `schemas/company.py`, `schemas/employee.py` Pydantic 스키마
- [x] Swagger 문서 확인 (`localhost:8000/docs` HTTP 200)
- [x] 역할 적용: 읽기=인증, 사업체 쓰기=ADMIN, 직원 쓰기=ADMIN|MANAGER
- [x] 검증: 201/404/401/403/409/400 + 소프트삭제 is_active=false

---

## 🟡 Sprint 2: 급여·4대보험 엔진 (3~4주차)

### Task 2-1: 급여 계산 엔진 ✅ (2026-06-23 완료, 13 tests PASS)
- [x] `core/payroll/insurance.py` — 4대보험 계산 함수
  - [x] 국민연금 (4.5% / 상하한 370k~6.17M 적용)
  - [x] 건강보험 (3.545% + 장기요양 12.95%)
  - [x] 고용보험 (0.9%)
  - [x] 산재보험 (업종별, 사업주 부담)
- [~] `core/payroll/income_tax.py` — **근사식**(구조 확정). 공식 NTS 간이세액표 적재 시 내부 교체
- [x] `core/payroll/calculator.py` — 통합 급여 계산기 (payroll_records 키 매핑)
- [x] `core/tax/withholding.py` — 사업소득 3.3% 계산
- [x] `tests/` (pytest) — §14 기대값(보험·원천세) + 항등/sanity 검증

### Task 2-2: 급여 API ✅ (2026-06-23 완료)
- [x] `api/v1/payroll.py`
  - [x] `GET /payroll` — 급여 목록 (회사/년월 필터)
  - [x] `POST /payroll/calculate` — 전 직원 자동 계산 (멱등 upsert)
  - [x] `POST /payroll/approve` — 급여 확정 (ADMIN, 전표 생성)
  - [x] `GET /payroll/withholding-tax` — 원천세 집계
  - [x] `GET /payroll/insurance-summary` — 4대보험 납부액
- [x] `api/v1/service_payments.py` — 프리랜서 사업소득 (3.3% 원천)
- [x] 전표 자동 생성 연결 (`core/bookkeeping/journal.py` + `account_codes.py`, 차=대 균형 검증)
- [x] 검증: calculate→approve→전표균형→403/401/집계 + pytest 13 회귀

### Task 2-3: Claude 급여 에이전트 ✅ (2026-06-23 완료, mock 검증)
- [x] `agents/claude/base_agent.py` — Claude API 기본 클래스 (manual agentic loop, claude-opus-4-8)
- [x] `agents/claude/payroll_agent.py` — Tool Use 구현
  - [x] `calculate_gross_pay` tool
  - [x] `calculate_income_tax` tool
  - [x] `calculate_4_insurance` tool
  - [x] `save_payroll_record` tool (DB 바인딩 upsert)
- [x] `agents/claude/tools.py` — PAYROLL_TOOLS (DEV_SPEC §7-1)
- [x] `api/v1/agents.py` — 에이전트 채팅 엔드포인트 (SSE, graceful error)
- [x] 검증: fake-client mock 테스트(루프/핸들러) + SSE 플러밍 + 401. 17 tests PASS
- [~] 실제 Claude 호출: 유효 ANTHROPIC_API_KEY 주입 시 동작 (현재 placeholder)

### Task 2-4: 프론트 급여 화면 ✅ (2026-06-23 완료, 브라우저 렌더 검증)
- [x] Next.js 14 스캐폴딩 (Task 1-1 미뤘던 frontend/ full 생성) + 스택 설치
- [x] `app/payroll/page.tsx` — 급여 목록 페이지 (연/월 + 사업체 필터)
- [x] `components/payroll/PayrollTable.tsx` (TanStack Table, 빈 상태)
- [x] `components/payroll/InsuranceCalculator.tsx` (클라이언트 미리보기, 백엔드값 일치)
- [x] `components/payroll/FreelancerPayment.tsx` (RHF+zod, 3.3% 미리보기)
- [x] `components/layout/Sidebar.tsx` + `TopBar.tsx`
- [x] `components/layout/CompanySwitcher.tsx` (Zustand, 5개 사업체)
- [x] lib(api/format/store/hooks) + constants(companies/taxRates)
- [x] 검증: npm run build 성공 + 브라우저 스크린샷(보험 135,000/106,350, 3.3% 967,000 일치)
- [~] 인증: dev 토큰(localStorage). 로그인 페이지는 후속

---

## 🟢 Sprint 3: 통장 분류·세금계산서 (5~6주차)

### Task 3-1: 은행 파서 구현 ✅ (2026-06-23 완료, 26 tests PASS)
- [x] `parsers/base_parser.py` — 추상 베이스(config-driven) + clean_amount/parse_date 헬퍼
- [x] `parsers/bank/kb_bank.py` — 국민은행 XLSX
- [x] `parsers/bank/shinhan_bank.py` — 신한은행 CSV
- [x] `parsers/bank/ibk_bank.py` — 기업은행 XLSX
- [x] `parsers/bank/hana_bank.py` — 하나은행 XLSX
- [x] `parsers/bank/woori_bank.py` — 우리은행 CSV (cp949 폴백)
- [x] `parsers/card/shinhan_card.py` — 신한 법인카드
- [x] `parsers/card/kb_card.py` — 국민 법인카드
- [x] `parsers/__init__.py` — PARSER_REGISTRY + get_parser
- [x] 검증: §14 test_kb_bank_parser + 7파서 합성 fixture + 헬퍼 + cp949
- [~] 파싱 방식: pandas 대신 openpyxl+csv (Python 3.14). 헤더는 추정 — 실데이터로 보정

### Task 3-2: AI 분류 에이전트 ✅ (2026-06-23 완료, 33 tests + DB 스모크)
- [x] `agents/claude/classifier_agent.py`
  - [x] 시스템 프롬프트 (§10-4, 업종/사업자유형 주입)
  - [x] `classify_transaction`/`flag_review_required` tool 정의 (§7-1, tools.py)
  - [x] 분류 = 구조화 JSON 단건 호출 (claude-opus-4-8), JSON 폴백
  - [x] 학습 패턴 = 확인 이력(is_confirmed) 재사용 (마이그레이션 없이)
- [x] `services/bank_import_service.py`
  - [x] 파일 파싱 → 정규화 (parsers.get_parser)
  - [x] AI 분류 호출 (known-pattern else classifier)
  - [x] BankTransaction 저장 + batch_id + 요약
  - [x] `transaction_journal_lines` (전표 빌딩블록 — apply는 Task 3-3)
- [x] 검증: mock classifier pytest(7) + DB 스모크(AWS→8120/0.97 저장·정리)

### Task 3-3: 통장 업로드 API + UI ✅ (2026-06-23 완료, 라이브 curl + 브라우저 렌더)
- [x] `api/v1/bank_import.py`
  - [x] `POST /bank-import/upload` (multipart → 파싱+분류+저장)
  - [x] `POST /bank-import/classify` (배치 재분류)
  - [x] `GET /bank-import/{batch_id}`
  - [x] `PATCH /bank-import/{tx_id}/confirm`
  - [x] `POST /bank-import/{batch_id}/apply` (확정→전표, 차=대 균형)
- [x] 서비스 보강: `_safe_classify`(키없이 폴백)·`classify_batch`·`apply_batch`
- [x] `app/bank-import/page.tsx`
- [x] `components/bank-import/FileUploadZone.tsx` (react-dropzone)
- [x] `components/bank-import/BankSelector.tsx` (7개 코드)
- [x] `components/bank-import/ClassificationResult.tsx` (인라인 확정 + 전표반영)
- [x] `lib/hooks/useBankImport.ts` (upload/batch/confirm/apply)
- [x] 검증: 34 pytest + curl upload→confirm→apply(전표 BANK-1-3/4 균형) + 브라우저 렌더

### Task 3-4: 세금계산서 관리 ✅ (2026-06-23 완료, 40 tests + 라이브 curl + 렌더)
- [x] `api/v1/tax_invoices.py` — CRUD (세액/합계 자동계산, DRAFT만 삭제)
- [x] `core/tax/invoice.py` — compute_amounts(10%) + issue_deadline(익월 10일)
- [x] 미발행 경고 — `GET /tax-invoices/unissued` (DRAFT 매출, deadline/overdue/imminent)
  - [~] 스케줄러(월말 자동 체크)는 Sprint 4 Task 4-1
- [x] `app/tax-invoices/page.tsx` + TaxInvoiceForm/Table + useTaxInvoices
- [x] 검증: compute/deadline 단위 + curl create→unissued(D-44 초과)→삭제보호 400 + 렌더(세액 미리보기)

---

## 🔵 Sprint 4: 세무·보고 자동화 (7~8주차)

### Task 4-1: 세무 캘린더 + 알림 ✅ (2026-06-23 완료, 45 tests + 라이브 curl)
- [x] `scheduler/task_scheduler.py` — APScheduler(AsyncIO, flag-gated via ENABLE_SCHEDULER)
- [x] `scheduler/jobs/tax_deadline_alert.py`
  - [x] 연간 신고 일정 자동 생성 (멱등, 42건/2026)
  - [x] D-7, D-3, D-1 알림 (notification_service, SMTP 미설정 시 로그)
- [x] `core/tax/schedule_template.py` — §10-3 템플릿 + alert_level (순수)
- [x] `api/v1/tax_filing.py`
  - [x] `GET /tax-schedules` (목록) + `/upcoming`(D-30) + `/alerts`(D-7)
  - [x] `POST /generate`·`/{id}/file`·`/{id}/dispatch`
- [x] `agents/brainos/{base_agent,tax_agent}.py` — Brain OS 파견 (graceful)
- [x] `main.py` lifespan + config(ENABLE_SCHEDULER/SMTP/BRAIN_OS)
- [x] 검증: 템플릿/알림/BrainOS mock + curl generate(멱등)/list/upcoming/alerts/file/dispatch

### Task 4-2: 재무제표 ✅ (2026-06-24 완료, 49 tests + 라이브 curl)
- [x] `core/reporting/income_statement.py` (순수)
- [x] `core/reporting/balance_sheet.py` (자산=부채+자본, balanced)
- [x] `core/reporting/cash_flow.py` (간이 현금흐름)
- [x] `services/report_service.py` — 전표 집계(GROUP BY 계정유형)
- [x] `api/v1/reports.py`
  - [x] `GET /reports/income-statement`
  - [x] `GET /reports/balance-sheet`
  - [x] `GET /reports/consolidated` (5사 합산)
  - [x] `POST /reports/generate-pdf` (reportlab 5.0, %PDF / HTML 폴백)
- [~] `app/reports/page.tsx` — 대시보드(4-3)와 함께 (이 Task는 백엔드+PDF)
- [x] 검증: 빌더 단위(순이익 70만/balanced) + curl(전표 시드→집계 정확→PDF 매직바이트)

### Task 4-3: 대시보드 완성 ✅ (2026-06-24 완료, 실데이터 브라우저 렌더)
- [x] `app/dashboard/page.tsx` (앱 진입점 → /dashboard)
- [x] `components/dashboard/MetricCard.tsx` (매출/순이익/임박마감/사업체)
- [x] `components/dashboard/DeadlineAlert.tsx` (D-1/D-3/D-7 색상)
- [x] `components/dashboard/CompanyStatusTable.tsx` (5사 일정/대기/완료)
- [x] `components/dashboard/AgentActivityFeed.tsx` (빈 상태, 4-4 연동)
- [x] `lib/hooks/useDashboard.ts` — consolidated/alerts/schedules/companies
- [x] CORS 개선 (main.py: localhost 포트 regex 허용)
- [~] `app/tax-calendar/page.tsx` — 세무 캘린더 전용 화면(후속, alerts API 재사용)
- [x] 검증: 데이터 시드 후 렌더 — 매출 100만/순이익 70만/5사 현황 정확. pytest 49 회귀

### Task 4-4: 에이전트 관리 UI
- [ ] `app/agents/page.tsx`
- [ ] `components/agents/AgentCard.tsx`
- [ ] `components/agents/AgentRegisterModal.tsx`
- [ ] `agents/brainos/report_agent.py` — 재무보고 파견
- [ ] `app/chat/page.tsx` — AI 채팅 인터페이스 (SSE)

---

## 📋 전체 진행률

| Sprint | 상태 | Tasks |
|--------|------|-------|
| Sprint 1 | ✅ 완료 | 1-1, 1-2, 1-3, 1-4 |
| Sprint 2 | ✅ 완료 | 2-1, 2-2, 2-3, 2-4 |
| Sprint 3 | ✅ 완료 | 3-1, 3-2, 3-3, 3-4 |
| Sprint 4 | 🟡 진행중 | ✅4-1, ✅4-2, 4-3, 4-4 |

**지금 시작: Task 1-1 → 프로젝트 초기 세팅**
