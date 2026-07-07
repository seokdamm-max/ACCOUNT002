"""SQLAlchemy async 엔진 및 세션 팩토리."""

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from config import settings

# postgresql+asyncpg://... 형식의 URL 사용
engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=True,
)

async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """요청 단위 async DB 세션을 제공하는 제너레이터."""
    async with async_session_maker() as session:
        yield session
