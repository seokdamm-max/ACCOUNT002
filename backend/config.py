"""애플리케이션 환경설정 (Pydantic Settings + .env 연동)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """`.env` 파일에서 환경변수를 로드하는 설정 싱글턴.

    이번 Task에서 사용하지 않는 키(BRAIN_OS_*, SMTP_* 등)는
    extra="ignore" 로 무시한다. 해당 Task에서 필드를 추가한다.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ----- AI 에이전트 -----
    ANTHROPIC_API_KEY: str = ""

    # ----- 데이터베이스 (docker-compose 호스트 포트 5433) -----
    DATABASE_URL: str = (
        "postgresql+asyncpg://accounting_user:password123@localhost:5433/accagent_db"
    )

    # ----- Redis (docker-compose 호스트 포트 6380) -----
    REDIS_URL: str = "redis://localhost:6380/0"

    # ----- 보안 -----
    SECRET_KEY: str = "change-me-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480  # 8시간 (활동 중에는 /auth/refresh 로 자동 연장)
    ENCRYPTION_KEY: str = ""

    # ----- Google OAuth -----
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    OAUTH_REDIRECT_BASE: str = "http://localhost:8000"  # Docker 배포 시: http://localhost:8022

    # ----- 초기 관리자 (시드용) -----
    INITIAL_ADMIN_EMAIL: str = "admin@accagent.com"
    INITIAL_ADMIN_PASSWORD: str = "admin1234"  # 운영 전 반드시 변경

    # ----- 파일 업로드 (마감 자료 등) -----
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 20

    # ----- 서버 -----
    DEBUG: bool = True
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8000
    FRONTEND_URL: str = "http://localhost:3000"

    # ----- 회사 기본 설정 -----
    DEFAULT_FISCAL_YEAR_END_MONTH: int = 12
    DEFAULT_TAX_YEAR: int = 2026

    # ----- 스케줄러 / 알림 -----
    ENABLE_SCHEDULER: bool = False  # True 시 lifespan 에서 APScheduler 기동
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    ALERT_EMAIL_TO: str = ""

    # ----- Brain OS -----
    BRAIN_OS_API_URL: str = ""
    BRAIN_OS_API_KEY: str = ""

    # ----- 팝빌(Popbill) 홈택스 전자세금계산서 수집 -----
    POPBILL_LINK_ID: str = ""
    POPBILL_SECRET_KEY: str = ""
    POPBILL_IS_TEST: bool = True  # True=팝빌 테스트베드, False=운영


settings = Settings()
