"""마감 알림 발송 서비스 (SMTP 미설정 시 로그 폴백)."""

import logging
import smtplib
from email.mime.text import MIMEText

from config import settings

logger = logging.getLogger("accagent.notification")


def _smtp_configured() -> bool:
    return bool(
        settings.SMTP_HOST
        and settings.SMTP_USER
        and settings.SMTP_PASSWORD
        and "your-" not in settings.SMTP_USER  # placeholder 감지
        and settings.ALERT_EMAIL_TO
    )


def send_deadline_alert(subject: str, body: str) -> bool:
    """알림 발송. SMTP 미설정/실패 시 로그만 남기고 True 반환(파이프라인 비중단)."""
    if not _smtp_configured():
        logger.info("[ALERT-LOG] %s\n%s", subject, body)
        return True
    try:
        msg = MIMEText(body, _charset="utf-8")
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_USER
        msg["To"] = settings.ALERT_EMAIL_TO
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as s:
            s.starttls()
            s.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            s.send_message(msg)
        return True
    except Exception as exc:  # noqa: BLE001 - 발송 실패를 흡수
        logger.warning("알림 발송 실패: %s", exc)
        return False
