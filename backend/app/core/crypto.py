import base64
import hashlib
import os
from cryptography.fernet import Fernet, InvalidToken
from app.core.settings import settings


def _get_fernet() -> Fernet:
    raw_key = (
        getattr(settings, "SETTINGS_ENCRYPTION_KEY", "") or os.getenv("SETTINGS_ENCRYPTION_KEY", "")
    ).strip()
    if raw_key:
        try:
            return Fernet(raw_key.encode("utf-8"))
        except Exception:
            digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
            return Fernet(base64.urlsafe_b64encode(digest))

    # Derive a stable Fernet key from JWT_SECRET_KEY when SETTINGS_ENCRYPTION_KEY is not set
    digest = hashlib.sha256(f"byob-settings:{settings.JWT_SECRET_KEY}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plain_text: str) -> str:
    if not plain_text:
        return ""
    return _get_fernet().encrypt(plain_text.encode("utf-8")).decode("utf-8")


def decrypt_secret(cipher_text: str) -> str:
    if not cipher_text:
        return ""
    try:
        return _get_fernet().decrypt(cipher_text.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        return ""


def mask_secret(plain_text: str, visible_tail: int = 5) -> str:
    if not plain_text:
        return ""
    if len(plain_text) <= visible_tail:
        return "•" * len(plain_text)
    return ("•" * 8) + plain_text[-visible_tail:]
