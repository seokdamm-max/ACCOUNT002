"""AccAgent FastAPI 애플리케이션 진입점."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from api.v1 import api_router
from config import settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    """ENABLE_SCHEDULER 시 APScheduler 기동/종료."""
    if settings.ENABLE_SCHEDULER:
        from scheduler.task_scheduler import shutdown_scheduler, start_scheduler

        start_scheduler()
        try:
            yield
        finally:
            shutdown_scheduler()
    else:
        yield


app = FastAPI(
    title="AccAgent API",
    description="법인 회계 자동화 에이전트 플랫폼 API",
    version="1.0.0",
    lifespan=lifespan,
)

# Session — authlib Google OAuth state 보관용
app.add_middleware(SessionMiddleware, secret_key=settings.SECRET_KEY)

# CORS — 개발 편의상 localhost 모든 포트 허용(Next dev 3000~3002 드리프트 대응).
# 운영에서는 allow_origin_regex 대신 allow_origins=[settings.FRONTEND_URL] 로 고정 권장.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://localhost:\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count"],  # 프론트 페이지네이션에서 전체 건수 읽기
)

# /api/v1 하위 라우터 등록
app.include_router(api_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
async def liveness() -> dict:
    """단순 라이브니스 체크 (DB 미접근)."""
    return {"status": "ok", "service": "accagent-api"}
