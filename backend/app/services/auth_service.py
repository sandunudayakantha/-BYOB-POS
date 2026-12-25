from datetime import UTC, datetime, timedelta
import logging
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.exceptions import (
    AppException,
    AuthenticationException,
    AuthorizationException,
    BadRequestException,
    ConflictException,
    DatabaseException,
    NotFoundException,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    verify_password,
)
from app.core.settings import settings
from app.models.enums import GeneralStatus, UserRole, UserStatus
from app.models.restaurant import Restaurant
from app.models.user import RefreshToken, User
from app.repositories.user_repo import RefreshTokenRepository, UserRepository
from app.schemas.user import Token, UserCreate, UserResponse

logger = logging.getLogger(__name__)
_DUMMY_PASSWORD_HASH = get_password_hash("TimingDefensePlaceholder123!")

class AuthService:
    def __init__(self) -> None:
        self.user_repo = UserRepository()
        self.refresh_token_repo = RefreshTokenRepository()

    def build_user_response(self, db: Session, user: User) -> UserResponse:
        from app.api.deps import get_user_permissions
        from app.models.branch import Branch
        from app.models.user import UserBranch

        resp = UserResponse.model_validate(user)
        resp.permissions = get_user_permissions(db, user)
        resp.role_name = user.role_rel.name if user.role_rel else user.role
        if user.role in (UserRole.SUPER_ADMIN.value, UserRole.RESTAURANT_OWNER.value):
            resp.branch_ids = []
            resp.branch_names = []
        else:
            links = (
                db.query(UserBranch, Branch)
                .join(Branch, Branch.id == UserBranch.branch_id)
                .filter(
                    UserBranch.user_id == user.id,
                    UserBranch.is_deleted.is_(False),
                    Branch.is_deleted.is_(False),
                )
                .order_by(Branch.name.asc())
                .all()
            )
            resp.branch_ids = [link.branch_id for link, _ in links]
            resp.branch_names = [branch.name for _, branch in links]
        return resp

    def register(self, db: Session, data: UserCreate) -> UserResponse:
        try:
            existing = self.user_repo.get_by_email(db, data.email)
            if existing:
                raise ConflictException("A user with this email already exists")

            if data.restaurant_id is not None:
                tenant = (
                    db.query(Restaurant)
                    .filter(Restaurant.id == data.restaurant_id, Restaurant.is_deleted.is_(False))
                    .first()
                )
                if not tenant:
                    raise NotFoundException("Target restaurant not found")

            user_dict = {
                "name": data.name,
                "email": data.email.lower().strip(),
                "password_hash": get_password_hash(data.password),
                "role": data.role.value if hasattr(data.role, "value") else str(data.role),
                "status": UserStatus.ACTIVE.value,
                "restaurant_id": data.restaurant_id,
            }
            user = self.user_repo.create(db, user_dict)
            return UserResponse.model_validate(user)
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error("auth_register_db_error", extra={"error": str(e)})
            raise DatabaseException("Registration failed due to database error")

    def login(self, db: Session, username: str, password: str) -> Token:
        try:
            user = self.user_repo.get_by_email(db, username)
            if not user:
                verify_password(password, _DUMMY_PASSWORD_HASH)
                raise AuthenticationException("Invalid email or password")

            now = datetime.now(UTC)
            lock_until = (
                user.lock_until.replace(tzinfo=UTC)
                if user.lock_until and user.lock_until.tzinfo is None
                else user.lock_until
            )
            if lock_until and lock_until > now:
                raise AuthenticationException("Account is temporarily locked. Try again later.")

            if not verify_password(password, user.password_hash):
                user.login_attempts += 1
                if user.login_attempts >= 5:
                    user.lock_until = now + timedelta(minutes=15)
                self.user_repo.commit(db)
                raise AuthenticationException("Invalid email or password")

            if user.status != UserStatus.ACTIVE.value:
                raise AuthorizationException("User account is suspended or inactive")

            if user.role != UserRole.SUPER_ADMIN.value and user.restaurant_id:
                tenant = db.query(Restaurant).filter(Restaurant.id == user.restaurant_id).first()
                if tenant and (tenant.is_deleted or tenant.status != GeneralStatus.ACTIVE.value):
                    raise AuthorizationException("Restaurant account is suspended or inactive")

            # Reset attempts on success
            user.login_attempts = 0
            user.lock_until = None

            access_token = create_access_token(user.id)
            refresh_token_val = create_refresh_token(user.id)

            # Store refresh token
            self.refresh_token_repo.create(
                db,
                {
                    "user_id": user.id,
                    "token": refresh_token_val,
                    "expires_at": datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
                },
            )

            return Token(
                access_token=access_token,
                refresh_token=refresh_token_val,
                token_type="bearer",
                user=self.build_user_response(db, user),
            )
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"auth_login_db_error: {e}", exc_info=True)
            raise DatabaseException("Login failed due to a server error")

    def refresh_token(self, db: Session, refresh_token_str: str) -> Token:
        try:
            payload = decode_token(refresh_token_str)
            if not payload or payload.get("type") != "refresh":
                raise AuthenticationException("Invalid refresh token")

            # Check if token exists in active tokens
            now = datetime.now(UTC)
            stored_token = self.refresh_token_repo.get_by_token(db, refresh_token_str)
            if not stored_token:
                # Check if it was recently rotated (not explicitly revoked via logout, where expires_at <= now)
                cutoff = now - timedelta(seconds=60)
                recent_token = (
                    db.query(RefreshToken)
                    .filter(
                        RefreshToken.token == refresh_token_str,
                        RefreshToken.is_deleted.is_(True),
                        RefreshToken.expires_at > now,
                        RefreshToken.updated_at >= cutoff,
                    )
                    .first()
                )
                if recent_token:
                    successor_window = (
                        recent_token.updated_at - timedelta(seconds=2)
                        if recent_token.updated_at
                        else cutoff
                    )
                    active_token = (
                        db.query(RefreshToken)
                        .filter(
                            RefreshToken.user_id == recent_token.user_id,
                            RefreshToken.is_deleted.is_(False),
                            RefreshToken.expires_at > now,
                            RefreshToken.created_at >= successor_window,
                        )
                        .order_by(RefreshToken.created_at.asc())
                        .first()
                    )
                    user = self.user_repo.get(db, recent_token.user_id)
                    if active_token and user and user.status == UserStatus.ACTIVE.value:
                        new_access_token = create_access_token(user.id)
                        return Token(
                            access_token=new_access_token,
                            refresh_token=active_token.token,
                            token_type="bearer",
                            user=self.build_user_response(db, user),
                        )
                raise AuthenticationException("Refresh token revoked or expired")

            expires_at = (
                stored_token.expires_at.replace(tzinfo=UTC)
                if stored_token.expires_at and stored_token.expires_at.tzinfo is None
                else stored_token.expires_at
            )
            if expires_at and expires_at <= now:
                self.refresh_token_repo.delete(db, stored_token)
                raise AuthenticationException("Refresh token expired")

            user = self.user_repo.get(db, stored_token.user_id)
            if not user or user.status != UserStatus.ACTIVE.value:
                raise AuthenticationException("User is no longer active")

            if user.role != UserRole.SUPER_ADMIN.value and user.restaurant_id:
                tenant = db.query(Restaurant).filter(Restaurant.id == user.restaurant_id).first()
                if tenant and (tenant.is_deleted or tenant.status != GeneralStatus.ACTIVE.value):
                    raise AuthorizationException("Restaurant account is suspended or inactive")

            # Invalidate old token and issue new pair
            self.refresh_token_repo.delete(db, stored_token)
            new_access_token = create_access_token(user.id)
            new_refresh_token = create_refresh_token(user.id)

            self.refresh_token_repo.create(
                db,
                {
                    "user_id": user.id,
                    "token": new_refresh_token,
                    "expires_at": datetime.now(UTC) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
                },
            )

            return Token(
                access_token=new_access_token,
                refresh_token=new_refresh_token,
                token_type="bearer",
                user=self.build_user_response(db, user),
            )
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"auth_refresh_db_error: {e}", exc_info=True)
            raise DatabaseException("Token refresh failed due to database error")

    def logout_user(self, db: Session, user_id: int) -> None:
        """Explicitly revoke all refresh tokens for the given user and disable grace-window replay."""
        try:
            now = datetime.now(UTC)
            db.query(RefreshToken).filter(
                RefreshToken.user_id == user_id,
                RefreshToken.is_deleted.is_(False),
            ).update(
                {"is_deleted": True, "expires_at": now, "updated_at": now},
                synchronize_session=False,
            )
            db.commit()
        except SQLAlchemyError as e:
            db.rollback()
            logger.error("auth_logout_db_error", extra={"error": str(e)})
            raise DatabaseException("Logout failed due to a server error")
