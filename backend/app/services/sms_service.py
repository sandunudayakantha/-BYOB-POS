import logging
import os

import httpx
from app.core.settings import settings

logger = logging.getLogger(__name__)


class SmsService:
    """Pluggable SMS delivery service for OTP approvals and future promotional SMS."""

    def send_sms(self, phone: str, message: str) -> bool:
        webhook_url = os.getenv("SMS_WEBHOOK_URL", "").strip()
        if webhook_url:
            try:
                api_key = os.getenv("SMS_API_KEY", "").strip()
                headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
                resp = httpx.post(
                    webhook_url,
                    json={"to": phone, "message": message},
                    headers=headers,
                    timeout=5.0,
                )
                resp.raise_for_status()
                return True
            except Exception as exc:
                logger.warning("SMS webhook failed for %s: %s", phone, exc)
                return False

        if settings.APP_ENV == "development":
            logger.info("[SMS-DEV] To=%s | Message=%s", phone, message)
            return True

        logger.error("SMS_WEBHOOK_URL is not configured in %s environment; SMS dropped", settings.APP_ENV)
        return False
