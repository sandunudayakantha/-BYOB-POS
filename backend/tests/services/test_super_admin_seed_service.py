import pytest
from sqlalchemy.orm import Session

from app.core.security import verify_password
from app.core.settings import settings
from app.models.enums import UserRole
from app.models.user import User
from app.services.super_admin_seed_service import sync_super_admin_seed


def test_sync_super_admin_skips_when_env_missing(db: Session, monkeypatch):
    monkeypatch.setattr(settings, "SUPER_ADMIN_EMAIL", "")
    monkeypatch.setattr(settings, "SUPER_ADMIN_PASSWORD", "")

    result = sync_super_admin_seed(db)
    assert result is None
    assert db.query(User).filter(User.role == UserRole.SUPER_ADMIN.value).count() == 0


def test_sync_super_admin_creates_once_and_is_idempotent(db: Session, monkeypatch):
    monkeypatch.setattr(settings, "SUPER_ADMIN_NAME", "Platform Boss")
    monkeypatch.setattr(settings, "SUPER_ADMIN_EMAIL", "Boss@Platform.com")
    monkeypatch.setattr(settings, "SUPER_ADMIN_PASSWORD", "StrongPass@123")

    created = sync_super_admin_seed(db)
    assert created is not None
    assert created.email == "boss@platform.com"
    assert created.name == "Platform Boss"
    assert created.role == UserRole.SUPER_ADMIN.value
    assert verify_password("StrongPass@123", created.password_hash)

    # Subsequent startup with a different password in env must not duplicate or overwrite existing account
    monkeypatch.setattr(settings, "SUPER_ADMIN_PASSWORD", "AnotherPass@456")
    again = sync_super_admin_seed(db)
    assert again is not None
    assert again.id == created.id
    assert db.query(User).filter(User.email == "boss@platform.com").count() == 1
    assert verify_password("StrongPass@123", again.password_hash)


def test_sync_super_admin_rejects_weak_password(db: Session, monkeypatch):
    monkeypatch.setattr(settings, "SUPER_ADMIN_EMAIL", "weak_admin@platform.com")
    monkeypatch.setattr(settings, "SUPER_ADMIN_PASSWORD", "weak")

    with pytest.raises(ValueError):
        sync_super_admin_seed(db)
