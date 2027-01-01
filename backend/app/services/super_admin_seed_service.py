import logging
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.core.settings import settings
from app.models.enums import UserRole, UserStatus
from app.models.user import User
from app.utils.validators import validate_password_strength

logger = logging.getLogger(__name__)


def sync_super_admin_seed(db: Session) -> User | None:
    """Idempotently seed the initial Super Admin account from environment variables.

    Skips cleanly if SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD is not configured.
    Never overwrites an existing account's password on subsequent startups.
    """
    admin_email = (settings.SUPER_ADMIN_EMAIL or "").strip().lower()
    admin_password = settings.SUPER_ADMIN_PASSWORD or ""
    admin_name = (settings.SUPER_ADMIN_NAME or "").strip() or "Super Admin"

    if not admin_email or not admin_password:
        logger.debug(
            "Skipping Super Admin startup seed: SUPER_ADMIN_EMAIL or SUPER_ADMIN_PASSWORD not set."
        )
        return None

    existing = (
        db.query(User)
        .filter(User.email == admin_email, User.is_deleted.is_(False))
        .first()
    )
    if existing:
        return existing

    # Enforce the same password policy used elsewhere before creating the account
    validate_password_strength(admin_password)

    admin = User(
        name=admin_name,
        email=admin_email,
        password_hash=get_password_hash(admin_password),
        role=UserRole.SUPER_ADMIN.value,
        status=UserStatus.ACTIVE.value,
        restaurant_id=None,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    logger.info("Seeded Super Admin account: %s", admin_email)
    return admin
