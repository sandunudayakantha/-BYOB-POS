import logging
import os
import re
from typing import Any

import httpx
from app.core.settings import settings

logger = logging.getLogger(__name__)


def normalize_lk_phone(raw: str) -> str | None:
    """Normalize Sri Lankan phone numbers to international E.164 digits without '+' (e.g. 94771234567)."""
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw.strip())
    if not digits:
        return None
    if digits.startswith("94") and len(digits) == 11:
        return digits
    if digits.startswith("0") and len(digits) == 10:
        return "94" + digits[1:]
    if len(digits) == 9 and digits.startswith("7"):
        return "94" + digits
    if 10 <= len(digits) <= 15:
        return digits
    return None


def normalize_sms_message(text: str) -> str:
    """Normalize line endings and replace smart punctuation so plain GSM-7 messages don't silently become Unicode or 2x SMS."""
    if not text:
        return ""
    cleaned = (
        text.replace("\r\n", "\n")
        .replace("\r", "\n")
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u2013", "-")
        .replace("\u2014", "-")
        .replace("\u00a0", " ")
    )
    return cleaned.strip()


def detect_sms_type(message: str) -> str:
    """Return 'unicode' if any non-GSM character (emoji, Sinhala, Tamil) is present, else 'plain'."""
    gsm_extended = {"^", "{", "}", "\\", "[", "~", "]", "|", "€"}
    for ch in message:
        if ord(ch) > 127 and ch not in gsm_extended:
            return "unicode"
    return "plain"


def calculate_sms_segments(message: str) -> int:
    """Estimate Text.lk SMS units per recipient (counting '\n' as '\r\n', GSM-7 extended as 2, Unicode as UTF-16)."""
    clean = normalize_sms_message(message)
    if not clean:
        return 0
    gsm_extended = {"^", "{", "}", "\\", "[", "~", "]", "|", "€"}
    if detect_sms_type(clean) == "unicode":
        utf16_len = 0
        for ch in clean:
            if ch == "\n":
                utf16_len += 2
            else:
                utf16_len += len(ch.encode("utf-16-le")) // 2
        return 1 if utf16_len <= 70 else (utf16_len + 66) // 67
    gsm_len = sum(2 if (ch == "\n" or ch in gsm_extended) else 1 for ch in clean)
    return 1 if gsm_len <= 160 else (gsm_len + 152) // 153


class SmsService:
    """Text.lk API v3 SMS gateway supporting per-tenant credentials (Hybrid SaaS Model 3)."""

    def _textlk_headers(self, token: str) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {token.strip()}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }

    def get_platform_token(self) -> str:
        return (settings.TEXTLK_API_TOKEN or os.getenv("TEXTLK_API_TOKEN", "")).strip()

    def get_sender_id(self) -> str:
        return (settings.TEXTLK_SENDER_ID or os.getenv("TEXTLK_SENDER_ID", "")).strip()

    def send_bulk_sms(
        self,
        phones: list[str],
        message: str,
        token: str | None = None,
        sender_id: str | None = None,
        allow_env_fallback: bool = True,
    ) -> dict[str, Any]:
        """Send one SMS to one or more comma-separated numbers via Text.lk v3.

        Returns {"ok": bool, "data": Any, "error": str | None, "simulated": bool}.
        """
        normalized: list[str] = []
        seen: set[str] = set()
        for p in phones:
            norm = normalize_lk_phone(p)
            if norm and norm not in seen:
                seen.add(norm)
                normalized.append(norm)

        if not normalized:
            return {"ok": False, "data": None, "error": "No valid recipient phone numbers", "simulated": False}

        clean_message = normalize_sms_message(message)
        if not clean_message:
            return {"ok": False, "data": None, "error": "Message body is empty", "simulated": False}

        effective_token = (token or (self.get_platform_token() if allow_env_fallback else "")).strip()
        effective_sender = (sender_id or (self.get_sender_id() if allow_env_fallback else "")).strip()
        api_url = (settings.TEXTLK_API_URL or "https://app.text.lk/api/v3/sms/send").strip()

        if effective_token and effective_sender:
            payload = {
                "recipient": ",".join(normalized),
                "sender_id": effective_sender,
                "type": detect_sms_type(clean_message),
                "message": clean_message,
            }
            try:
                resp = httpx.post(
                    api_url,
                    json=payload,
                    headers=self._textlk_headers(effective_token),
                    timeout=15.0,
                )
                body = resp.json() if resp.content else {}
                if resp.status_code >= 400 or body.get("status") == "error":
                    err_msg = body.get("message") or f"HTTP {resp.status_code}"
                    logger.warning("Text.lk SMS send failed: %s", err_msg)
                    return {"ok": False, "data": body, "error": str(err_msg), "simulated": False}
                return {"ok": True, "data": body.get("data"), "error": None, "simulated": False}
            except Exception as exc:
                logger.warning("Text.lk SMS request error: %s", exc)
                return {"ok": False, "data": None, "error": str(exc), "simulated": False}

        # Fallback: legacy generic webhook if configured
        webhook_url = os.getenv("SMS_WEBHOOK_URL", "").strip() if allow_env_fallback else ""
        if webhook_url:
            try:
                api_key = os.getenv("SMS_API_KEY", "").strip()
                headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
                resp = httpx.post(
                    webhook_url,
                    json={"to": ",".join(normalized), "message": clean_message},
                    headers=headers,
                    timeout=10.0,
                )
                resp.raise_for_status()
                return {"ok": True, "data": None, "error": None, "simulated": False}
            except Exception as exc:
                logger.warning("SMS webhook failed: %s", exc)
                return {"ok": False, "data": None, "error": str(exc), "simulated": False}

        if settings.APP_ENV == "development" and allow_env_fallback:
            logger.info("[SMS-DEV] To=%s | Message=%s", ",".join(normalized), clean_message)
            return {"ok": True, "data": {"simulated": True}, "error": None, "simulated": True}

        return {
            "ok": False,
            "data": None,
            "error": "SMS gateway is not configured for this restaurant. Add your Text.lk Sender ID and API token in SMS Settings.",
            "simulated": False,
        }

    def send_sms(self, phone: str, message: str) -> bool:
        return bool(self.send_bulk_sms([phone], message)["ok"])

    def get_balance(
        self,
        token: str | None = None,
        sender_id: str | None = None,
        allow_env_fallback: bool = True,
    ) -> dict[str, Any]:
        """Fetch remaining SMS balance from Text.lk GET /api/v3/balance."""
        effective_token = (token or (self.get_platform_token() if allow_env_fallback else "")).strip()
        effective_sender = (sender_id or (self.get_sender_id() if allow_env_fallback else "")).strip()
        balance_url = (settings.TEXTLK_BALANCE_URL or "https://app.text.lk/api/v3/balance").strip()
        if not effective_token:
            return {
                "configured": False,
                "remaining_units": None,
                "sender_id": effective_sender,
                "error": None if settings.APP_ENV == "development" else "Text.lk API token not configured",
            }
        try:
            resp = httpx.get(balance_url, headers=self._textlk_headers(effective_token), timeout=10.0)
            body = resp.json() if resp.content else {}
            if resp.status_code >= 400 or body.get("status") == "error":
                return {
                    "configured": True,
                    "remaining_units": None,
                    "sender_id": effective_sender,
                    "error": str(body.get("message") or f"HTTP {resp.status_code}"),
                }
            data = body.get("data")
            remaining = None
            if isinstance(data, dict):
                raw_val = data.get("remaining_balance") or data.get("remaining_unit") or data.get("balance")
                if raw_val is not None:
                    remaining = str(raw_val)
            elif data is not None:
                remaining = str(data)
            return {
                "configured": True,
                "remaining_units": remaining,
                "sender_id": effective_sender,
                "raw": data,
                "error": None,
            }
        except Exception as exc:
            logger.warning("Text.lk balance fetch failed: %s", exc)
            return {
                "configured": True,
                "remaining_units": None,
                "sender_id": effective_sender,
                "error": str(exc),
            }


sms_service = SmsService()
