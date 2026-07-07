"""기본 데이터 시드 오케스트레이터 (멱등).

실행:  python -m database.seeds.run_all
기존 레코드는 code/account_code 기준으로 건너뛰므로 재실행해도 안전하다.
"""

import asyncio

from sqlalchemy import select

from database.connection import async_session_maker
from database.seeds.chart_of_accounts import account_rows
from database.seeds.companies import company_rows
from database.seeds.users import admin_row
from models import ChartOfAccount, Company, User


async def seed_companies(session) -> int:
    """5개 사업체 시드. 신규 삽입 건수 반환."""
    existing = set(
        (await session.execute(select(Company.code))).scalars().all()
    )
    inserted = 0
    for row in company_rows():
        if row["code"] in existing:
            continue
        session.add(Company(**row))
        inserted += 1
    return inserted


async def seed_chart_of_accounts(session) -> int:
    """공통 계정과목 시드(company_id=NULL). 신규 삽입 건수 반환."""
    existing = set(
        (
            await session.execute(
                select(ChartOfAccount.account_code).where(
                    ChartOfAccount.company_id.is_(None)
                )
            )
        )
        .scalars()
        .all()
    )
    inserted = 0
    for row in account_rows():
        if row["account_code"] in existing:
            continue
        session.add(ChartOfAccount(**row))
        inserted += 1
    return inserted


async def seed_users(session) -> int:
    """초기 관리자 시드. 신규 삽입 건수 반환."""
    row = admin_row()
    existing = set(
        (await session.execute(select(User.email))).scalars().all()
    )
    if row["email"] in existing:
        return 0
    session.add(User(**row))
    return 1


async def main() -> None:
    async with async_session_maker() as session:
        n_companies = await seed_companies(session)
        n_accounts = await seed_chart_of_accounts(session)
        n_users = await seed_users(session)
        await session.commit()

    print(f"[seed] companies: +{n_companies} inserted")
    print(f"[seed] chart_of_accounts: +{n_accounts} inserted")
    print(f"[seed] users: +{n_users} inserted")
    print("[seed] done.")


if __name__ == "__main__":
    asyncio.run(main())
