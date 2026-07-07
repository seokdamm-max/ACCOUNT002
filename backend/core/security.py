"""비밀번호 해싱 및 JWT 토큰 유틸.

라이브러리: pwdlib[bcrypt](해싱) + PyJWT(토큰).
설정값은 config.settings 의 SECRET_KEY/ALGORITHM/ACCESS_TOKEN_EXPIRE_MINUTES 사용.
"""

from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.bcrypt import BcryptHasher

from config import settings

# bcrypt 해셔 (DEV_SPEC 명시 알고리즘). 모듈 레벨 싱글턴.
# .recommended() 는 argon2 를 요구하므로 bcrypt 만 명시적으로 구성한다.
_password_hash = PasswordHash((BcryptHasher(),))


def hash_password(plain: str) -> str:
    """평문 비밀번호를 해싱한다."""
    return _password_hash.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    """평문과 해시가 일치하는지 검증한다."""
    return _password_hash.verify(plain, hashed)


def create_access_token(
    subject: str | int,
    role: str,
    expires_delta: timedelta | None = None,
) -> str:
    """JWT 액세스 토큰 생성. payload: sub, role, exp."""
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload = {"sub": str(subject), "role": role, "exp": expire}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> dict:
    """JWT 디코드. 검증 실패 시 jwt 예외를 그대로 발생(호출부에서 401 처리)."""
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])


# ---------- API 키 암호화 (Fernet AES-128-CBC) ----------

def _derive_fernet_key(raw: str | bytes) -> bytes:
    """임의의 ENCRYPTION_KEY 문자열을 유효한 Fernet 키(32바이트 url-safe base64)로 변환.

    이미 올바른 Fernet 키면 그대로 사용하고, 아니면 SHA-256 해시로 32바이트를
    만들어 base64 인코딩한다. → .env 에 아무 문자열을 넣어도 안전하게 동작.
    """
    import base64
    import hashlib

    from cryptography.fernet import Fernet

    raw_bytes = raw.encode() if isinstance(raw, str) else raw
    try:
        Fernet(raw_bytes)  # 형식 검증만 (유효하면 그대로)
        return raw_bytes
    except Exception:  # noqa: BLE001 - 유효하지 않으면 파생
        digest = hashlib.sha256(raw_bytes).digest()  # 32 bytes
        return base64.urlsafe_b64encode(digest)


def _get_fernet():  # type: ignore[no-untyped-def]
    """ENCRYPTION_KEY 미설정 시 RuntimeError."""
    from cryptography.fernet import Fernet  # 지연 임포트 — 미설치 환경 보호

    key = settings.ENCRYPTION_KEY
    if not key:
        raise RuntimeError("ENCRYPTION_KEY 가 설정되지 않았습니다. .env 에 추가하세요.")
    return Fernet(_derive_fernet_key(key))


def encrypt_api_key(plain: str) -> str:
    """평문 API 키를 Fernet 암호화하여 Base64 문자열로 반환."""
    return _get_fernet().encrypt(plain.encode()).decode()


def decrypt_api_key(enc: str) -> str:
    """Fernet 암호문을 복호화. 키 불일치 시 ValueError."""
    from cryptography.fernet import InvalidToken

    try:
        return _get_fernet().decrypt(enc.encode()).decode()
    except InvalidToken as exc:
        raise ValueError("API 키 복호화 실패 — ENCRYPTION_KEY 확인 필요") from exc
