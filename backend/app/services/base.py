from __future__ import annotations
import logging
from typing import TYPE_CHECKING, Generic, TypeVar
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.exceptions import AppException, DatabaseException, NotFoundException
from app.db.base import Base
from app.models.enums import UserRole
from app.repositories.base import BaseRepository
from app.services.tenant_resolver import resolve_tenant_restaurant_id

if TYPE_CHECKING:
    from app.models.user import User

logger = logging.getLogger(__name__)
ModelType = TypeVar("ModelType", bound=Base)

class BaseCRUDService(Generic[ModelType]):
    def __init__(self, repo: BaseRepository[ModelType], *, entity_name: str, resource_name: str) -> None:
        self.repo = repo
        self.entity_name = entity_name
        self.resource_name = resource_name

    def create(self, db: Session, data: BaseModel, **extra) -> ModelType:
        try:
            payload = data.model_dump(exclude_unset=True)
            payload.update(extra)
            return self.repo.create(db, payload)
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"create_{self.resource_name}_db_error", extra={"error": str(e)})
            raise DatabaseException(f"Failed to create {self.resource_name} due to database error")

    def _verify_tenant_ownership(self, db: Session, obj: ModelType, user: User | None) -> None:
        if user is None or user.role == UserRole.SUPER_ADMIN.value:
            return

        user_rest_id = resolve_tenant_restaurant_id(db, user)
        if hasattr(obj, "restaurant_id"):
            if not user_rest_id or getattr(obj, "restaurant_id") != user_rest_id:
                raise NotFoundException(f"{self.entity_name} not found")
            return

        if hasattr(obj, "menu_id"):
            from app.models.menu import Menu

            parent_menu = (
                db.query(Menu)
                .filter(Menu.id == getattr(obj, "menu_id"), Menu.is_deleted.is_(False))
                .first()
            )
            if not parent_menu or not user_rest_id or parent_menu.restaurant_id != user_rest_id:
                raise NotFoundException(f"{self.entity_name} not found")

    def get(self, db: Session, item_id: int, user: User | None = None) -> ModelType:
        try:
            obj = self.repo.get(db, item_id)
            if not obj:
                raise NotFoundException(f"{self.entity_name} not found")
            self._verify_tenant_ownership(db, obj, user)
            return obj
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"get_{self.resource_name}_db_error", extra={"error": str(e)})
            raise DatabaseException(f"Failed to get {self.resource_name} due to database error")

    def list(self, db: Session, skip: int = 0, limit: int = 100) -> tuple[int, list[ModelType]]:
        try:
            return self.repo.list_paginated(db, skip=skip, limit=limit)
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"list_{self.resource_name}_db_error", extra={"error": str(e)})
            raise DatabaseException(f"Failed to list {self.resource_name} due to database error")

    def update(self, db: Session, item_id: int, data: BaseModel, user: User | None = None) -> ModelType:
        try:
            obj = self.repo.get(db, item_id)
            if not obj:
                raise NotFoundException(f"{self.entity_name} not found")
            self._verify_tenant_ownership(db, obj, user)
            return self.repo.update(db, obj, data.model_dump(exclude_unset=True))
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"update_{self.resource_name}_db_error", extra={"error": str(e)})
            raise DatabaseException(f"Failed to update {self.resource_name} due to database error")

    def delete(self, db: Session, item_id: int, user: User | None = None) -> None:
        try:
            obj = self.repo.get(db, item_id)
            if not obj:
                raise NotFoundException(f"{self.entity_name} not found")
            self._verify_tenant_ownership(db, obj, user)
            self.repo.delete(db, obj)
        except AppException:
            raise
        except SQLAlchemyError as e:
            db.rollback()
            logger.error(f"delete_{self.resource_name}_db_error", extra={"error": str(e)})
            raise DatabaseException(f"Failed to delete {self.resource_name} due to database error")
