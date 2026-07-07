"""통장 임포트 서비스: 파싱 → AI 분류 → DB 저장 → (확정) 전표 반영."""

from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.bookkeeping.account_codes import ACCOUNT_NAMES, BANK
from models import (
    Agent,
    BankTransaction,
    ChartOfAccount,
    Company,
    JournalEntry,
    JournalEntryLine,
)
from parsers import get_parser
from parsers.base_parser import ParsedTransaction


def _dec(v) -> Decimal:
    return Decimal(str(v or 0))


# 회계 분류를 잘하는 에이전트 선별용 키워드(이름/capabilities)
_ACCOUNTANT_HINTS = ("회계", "분류", "부기", "기장", "장부", "세무", "account", "bookkeep", "classif")


async def resolve_classifier(db: AsyncSession):
    """계정과목 분류기를 결정한다.

    1순위: 등록된 'AI 회계사'(Brain OS 파견 에이전트) — api/v1/agents 로 등록.
    2순위: Claude API 직접 호출(TransactionClassifier).
    Brain OS/Claude 모두 실패 시 각 호출부의 _safe_classify 가 '검토 필요'로 흡수한다.
    """
    from core.security import decrypt_api_key

    agents = list(
        (
            await db.execute(
                select(Agent).where(
                    Agent.is_active.is_(True),
                    Agent.agent_type == "BRAIN_OS",
                )
            )
        ).scalars().all()
    )
    # 연결정보(주소/토큰/원격 agent_id)가 완비된 것만
    usable = [a for a in agents if a.api_endpoint and a.api_key_enc and a.model_name]

    def _score(a: Agent) -> int:
        blob = f"{a.name or ''} {a.capabilities or ''}".lower()
        return sum(1 for h in _ACCOUNTANT_HINTS if h in blob)

    usable.sort(key=_score, reverse=True)
    for a in usable:
        try:
            token = decrypt_api_key(a.api_key_enc)
        except Exception:  # noqa: BLE001 - 복호화 실패 시 다음 후보
            continue
        from agents.brainos.classifier_agent import BrainOSClassifier

        return BrainOSClassifier(a.api_endpoint, token, a.model_name)

    # 폴백: Claude 직접 분류
    from agents.claude.classifier_agent import TransactionClassifier

    return TransactionClassifier()


def _fallback_classification(reason: str = "분류 보류") -> dict:
    return {
        "account_code": "",
        "account_name": "",
        "confidence": 0.0,
        "review_required": True,
        "review_reason": reason,
        "tax_note": "",
    }


async def _safe_classify(classifier, **kwargs) -> dict:
    """classifier 호출을 보호 — 키/네트워크 실패 시 폴백(검토 필요)."""
    try:
        return await classifier.classify_one(**kwargs)
    except Exception as exc:  # noqa: BLE001 - AI 실패를 파이프라인 중단 없이 흡수
        return _fallback_classification(f"AI 분류 실패: {exc.__class__.__name__}")


class BankImportService:
    """은행/카드 명세서 임포트."""

    def parse(self, bank_code: str, file_path) -> list[ParsedTransaction]:
        return get_parser(bank_code).parse(file_path)

    # ---------- 순수 변환 (테스트 대상) ----------
    @staticmethod
    def _build_row(
        company_id: int,
        bank_code: str,
        account_no: str | None,
        parsed: ParsedTransaction,
        classification: dict,
        batch_id: int,
    ) -> dict:
        """ParsedTransaction + 분류 → BankTransaction 컬럼 dict."""
        note_parts = [
            classification.get("review_reason") or "",
            classification.get("tax_note") or "",
        ]
        ai_note = " / ".join(p for p in note_parts if p) or None
        return {
            "company_id": company_id,
            "bank_code": bank_code,
            "account_no": account_no,
            "transaction_date": parsed.transaction_date,
            "description": parsed.description,
            "debit": _dec(parsed.debit),
            "credit": _dec(parsed.credit),
            "balance": _dec(parsed.balance) if parsed.balance is not None else None,
            "raw_data": parsed.raw_data,
            "ai_account_code": classification.get("account_code") or None,
            "ai_account_name": classification.get("account_name") or None,
            "ai_confidence": _dec(classification.get("confidence", 0)),
            "ai_note": ai_note,
            "is_confirmed": False,
            "import_batch_id": batch_id,
        }

    @staticmethod
    def _summary(rows: list[dict]) -> dict:
        auto = sum(
            1
            for r in rows
            if r["ai_account_code"] and float(r["ai_confidence"]) >= 0.9
        )
        review = sum(
            1 for r in rows if not r["ai_account_code"] or float(r["ai_confidence"]) < 0.9
        )
        unclassified = sum(1 for r in rows if not r["ai_account_code"])
        return {
            "total": len(rows),
            "auto_classified": auto,
            "review_required": review,
            "unclassified": unclassified,
        }

    # ---------- 학습 패턴 (확인 이력 재사용) ----------
    @staticmethod
    async def _known_account(
        db: AsyncSession, company_id: int, description: str
    ) -> dict | None:
        if not description:
            return None
        stmt = (
            select(BankTransaction)
            .where(
                BankTransaction.company_id == company_id,
                BankTransaction.description == description,
                BankTransaction.is_confirmed.is_(True),
                BankTransaction.confirmed_account_code.isnot(None),
            )
            .order_by(BankTransaction.id.desc())
            .limit(1)
        )
        prev = (await db.execute(stmt)).scalar_one_or_none()
        if prev is None:
            return None
        code = prev.confirmed_account_code
        name = await db.scalar(
            select(ChartOfAccount.account_name)
            .where(ChartOfAccount.account_code == code)
            .limit(1)
        )
        return {
            "account_code": code,
            "account_name": name or prev.ai_account_name or "",
            "confidence": 1.0,
            "review_required": False,
            "review_reason": "",
            "tax_note": "학습 패턴(확인 이력) 재사용",
        }

    async def _next_batch_id(self, db: AsyncSession, company_id: int) -> int:
        cur = await db.scalar(
            select(BankTransaction.import_batch_id)
            .where(BankTransaction.company_id == company_id)
            .order_by(BankTransaction.import_batch_id.desc())
            .limit(1)
        )
        return (cur or 0) + 1

    # ---------- 임포트 ----------
    async def import_file(
        self,
        db: AsyncSession,
        *,
        company_id: int,
        bank_code: str,
        file_path,
        account_no: str | None = None,
        classifier=None,
    ) -> dict:
        company = await db.get(Company, company_id)
        if company is None:
            raise ValueError("존재하지 않는 사업체입니다.")

        if classifier is None:
            classifier = await resolve_classifier(db)

        parsed_list = self.parse(bank_code, file_path)
        batch_id = await self._next_batch_id(db, company_id)

        rows: list[dict] = []
        for p in parsed_list:
            known = await self._known_account(db, company_id, p.description)
            if known is not None:
                classification = known
            else:
                classification = await _safe_classify(
                    classifier,
                    description=p.description,
                    amount=p.debit or p.credit,
                    is_debit=p.debit > 0,
                    industry_type=company.industry_type,
                    biz_type=company.biz_type,
                )
            row = self._build_row(
                company_id, bank_code, account_no, p, classification, batch_id
            )
            rows.append(row)
            db.add(BankTransaction(**row))

        await db.commit()

        summary = self._summary(rows)
        return {
            "batch_id": batch_id,
            **summary,
            "transactions": [
                {
                    "transaction_date": str(r["transaction_date"]),
                    "description": r["description"],
                    "debit": float(r["debit"]),
                    "credit": float(r["credit"]),
                    "ai_account_code": r["ai_account_code"],
                    "ai_account_name": r["ai_account_name"],
                    "ai_confidence": float(r["ai_confidence"]),
                }
                for r in rows
            ],
        }

    # ---------- 배치 재분류 ----------
    async def classify_batch(
        self, db: AsyncSession, batch_id: int, *, classifier=None
    ) -> dict:
        """배치의 미확정 거래를 (재)분류한다."""
        rows = list(
            (
                await db.execute(
                    select(BankTransaction).where(
                        BankTransaction.import_batch_id == batch_id,
                        BankTransaction.is_confirmed.is_(False),
                    )
                )
            )
            .scalars()
            .all()
        )
        if not rows:
            return {"batch_id": batch_id, "classified": 0}

        if classifier is None:
            classifier = await resolve_classifier(db)

        companies: dict[int, Company] = {}
        classified = 0
        for tx in rows:
            company = companies.get(tx.company_id)
            if company is None:
                company = await db.get(Company, tx.company_id)
                companies[tx.company_id] = company
            known = await self._known_account(db, tx.company_id, tx.description or "")
            c = known or await _safe_classify(
                classifier,
                description=tx.description or "",
                amount=float(tx.debit or tx.credit or 0),
                is_debit=float(tx.debit or 0) > 0,
                industry_type=company.industry_type,
                biz_type=company.biz_type,
            )
            tx.ai_account_code = c.get("account_code") or None
            tx.ai_account_name = c.get("account_name") or None
            tx.ai_confidence = _dec(c.get("confidence", 0))
            note = " / ".join(
                p for p in (c.get("review_reason"), c.get("tax_note")) if p
            )
            tx.ai_note = note or None
            classified += 1

        await db.commit()
        return {"batch_id": batch_id, "classified": classified}

    # ---------- 전표 반영 ----------
    async def apply_batch(
        self, db: AsyncSession, batch_id: int, *, created_by: int | None = None
    ) -> dict:
        """확정·미전표 거래마다 복식부기 전표를 생성한다."""
        rows = list(
            (
                await db.execute(
                    select(BankTransaction).where(
                        BankTransaction.import_batch_id == batch_id,
                        BankTransaction.is_confirmed.is_(True),
                        BankTransaction.journal_entry_id.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )

        entry_ids: list[int] = []
        for tx in rows:
            code = tx.confirmed_account_code or tx.ai_account_code
            if not code:
                continue
            name = await db.scalar(
                select(ChartOfAccount.account_name)
                .where(ChartOfAccount.account_code == code)
                .limit(1)
            ) or (tx.ai_account_name or "")

            entry = JournalEntry(
                company_id=tx.company_id,
                entry_no=f"BANK-{tx.company_id}-{tx.id}",
                entry_date=tx.transaction_date,
                description=(tx.description or "")[:500],
                entry_type="BANK",
                source_type="BANK_TX",
                source_id=tx.id,
                status="DRAFT",
                created_by=created_by,
            )
            db.add(entry)
            await db.flush()

            for ln in transaction_journal_lines(
                debit=float(tx.debit or 0),
                credit=float(tx.credit or 0),
                account_code=code,
                account_name=name,
            ):
                db.add(JournalEntryLine(entry_id=entry.id, **ln))

            tx.journal_entry_id = entry.id
            entry_ids.append(entry.id)

        await db.commit()
        return {"batch_id": batch_id, "applied": len(entry_ids), "journal_entry_ids": entry_ids}


def transaction_journal_lines(
    *, debit: float, credit: float, account_code: str, account_name: str
) -> list[dict]:
    """거래 1건 → 복식부기 분개 라인. (Task 3-3 apply 에서 사용)

    출금(지출): 차) 분류계정  대) 보통예금
    입금(수입): 차) 보통예금  대) 분류계정
    """
    bank_name = ACCOUNT_NAMES[BANK]
    if debit > 0:
        return [
            {"line_no": 1, "account_code": account_code, "account_name": account_name, "debit": debit, "credit": 0},
            {"line_no": 2, "account_code": BANK, "account_name": bank_name, "debit": 0, "credit": debit},
        ]
    return [
        {"line_no": 1, "account_code": BANK, "account_name": bank_name, "debit": credit, "credit": 0},
        {"line_no": 2, "account_code": account_code, "account_name": account_name, "debit": 0, "credit": credit},
    ]
