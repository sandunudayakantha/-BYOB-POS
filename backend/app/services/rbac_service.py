from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.api.permissions import SYSTEM_SETTINGS, TENANT_PERMISSION_AREAS
from app.core.exceptions import (
    AuthorizationException,
    BadRequestException,
    ConflictException,
    NotFoundException,
)
from app.models.enums import UserRole
from app.models.rbac import Permission, Role, RolePermission
from app.models.user import User
from app.schemas.rbac import PermissionResponse, RoleCreate, RoleResponse, RoleUpdate
from app.services.rbac_seed_service import sync_rbac_seed


class RbacService:
    def _resolve_restaurant_id(self, user: User) -> int:
        if user.restaurant_id:
            return user.restaurant_id
        raise AuthorizationException("Restaurant context is required")

    def _ensure_seeded(self, db: Session) -> None:
        has_perms = db.query(Permission.id).first()
        if not has_perms:
            sync_rbac_seed(db)
        else:
            # Ensure newly added permission areas exist
            existing_areas = {
                row[0] for row in db.query(Permission.area).filter(Permission.is_deleted == False).all()
            }
            if not TENANT_PERMISSION_AREAS.issubset(existing_areas):
                sync_rbac_seed(db)

    def list_permissions(self, db: Session, user: User) -> list[PermissionResponse]:
        self._ensure_seeded(db)
        q = db.query(Permission).filter(Permission.is_deleted == False)
        if user.role != UserRole.SUPER_ADMIN.value:
            q = q.filter(Permission.area != SYSTEM_SETTINGS)
        rows = q.order_by(Permission.area.asc()).all()
        return [PermissionResponse.model_validate(r) for r in rows]

    def _to_role_response(self, db: Session, role: Role, restaurant_id: int) -> RoleResponse:
        perms = [
            rp.permission.area
            for rp in role.role_permissions
            if not rp.is_deleted and rp.permission and not rp.permission.is_deleted
        ]
        user_count = (
            db.query(func.count(User.id))
            .filter(
                User.restaurant_id == restaurant_id,
                User.is_deleted == False,
                (User.role_id == role.id) | ((User.role_id.is_(None)) & (User.role == role.name)),
            )
            .scalar()
            or 0
        )
        return RoleResponse(
            id=role.id,
            restaurant_id=role.restaurant_id,
            name=role.name,
            description=role.description or "",
            is_system=role.restaurant_id is None,
            permission_areas=sorted(set(perms)),
            user_count=int(user_count),
        )

    def list_roles(self, db: Session, user: User) -> list[RoleResponse]:
        self._ensure_seeded(db)
        rest_id = self._resolve_restaurant_id(user)
        roles = (
            db.query(Role)
            .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
            .filter(
                Role.is_deleted == False,
                Role.name != UserRole.SUPER_ADMIN.value,
                (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
            )
            .order_by(Role.restaurant_id.is_(None).desc(), Role.name.asc())
            .all()
        )
        # Prefer tenant-scoped override if a restaurant customized BRANCH_MANAGER / STAFF
        by_name: dict[str, Role] = {}
        for r in roles:
            key = r.name.lower()
            if key not in by_name or r.restaurant_id is not None:
                by_name[key] = r
        ordered = sorted(by_name.values(), key=lambda x: (x.restaurant_id is not None, x.name))
        return [self._to_role_response(db, r, rest_id) for r in ordered]

    def _sync_role_permissions(self, db: Session, role: Role, areas: list[str], is_super_admin: bool) -> None:
        cleaned_areas = {a.strip() for a in areas if a and a.strip()}
        if not is_super_admin and SYSTEM_SETTINGS in cleaned_areas:
            raise AuthorizationException("Cannot assign system.settings permission")

        valid_perms = (
            db.query(Permission)
            .filter(Permission.area.in_(cleaned_areas), Permission.is_deleted == False)
            .all()
            if cleaned_areas
            else []
        )
        valid_map = {p.area: p for p in valid_perms}
        unknown = cleaned_areas - set(valid_map.keys())
        if unknown:
            raise BadRequestException(f"Unknown permission area(s): {', '.join(sorted(unknown))}")

        existing_links = (
            db.query(RolePermission)
            .filter(RolePermission.role_id == role.id, RolePermission.is_deleted == False)
            .all()
        )
        for link in existing_links:
            link.is_deleted = True

        for perm in valid_perms:
            db.add(RolePermission(role_id=role.id, permission_id=perm.id))

    def create_role(self, db: Session, user: User, payload: RoleCreate) -> RoleResponse:
        self._ensure_seeded(db)
        rest_id = self._resolve_restaurant_id(user)
        name = payload.name.strip()

        dup = (
            db.query(Role)
            .filter(
                Role.is_deleted == False,
                func.lower(Role.name) == name.lower(),
                (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
            )
            .first()
        )
        if dup:
            raise ConflictException(f"Role '{name}' already exists")

        role = Role(
            restaurant_id=rest_id,
            name=name,
            description=(payload.description or "").strip(),
        )
        db.add(role)
        db.flush()

        self._sync_role_permissions(
            db, role, payload.permission_areas, user.role == UserRole.SUPER_ADMIN.value
        )
        db.commit()

        reloaded = (
            db.query(Role)
            .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
            .filter(Role.id == role.id)
            .first()
        )
        return self._to_role_response(db, reloaded, rest_id)

    def update_role(self, db: Session, user: User, role_id: int, payload: RoleUpdate) -> RoleResponse:
        self._ensure_seeded(db)
        rest_id = self._resolve_restaurant_id(user)
        role = (
            db.query(Role)
            .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
            .filter(Role.id == role_id, Role.is_deleted == False)
            .first()
        )
        if not role:
            raise NotFoundException("Role not found")
        if role.name in (UserRole.SUPER_ADMIN.value, UserRole.RESTAURANT_OWNER.value):
            raise BadRequestException("Owner and Super Admin permissions cannot be restricted")
        if role.restaurant_id is not None and role.restaurant_id != rest_id:
            raise NotFoundException("Role not found")

        # Copy-on-write: if editing a global default role (BRANCH_MANAGER / STAFF), create a tenant override
        if role.restaurant_id is None:
            existing_override = (
                db.query(Role)
                .filter(
                    Role.restaurant_id == rest_id,
                    func.lower(Role.name) == role.name.lower(),
                    Role.is_deleted == False,
                )
                .first()
            )
            if existing_override:
                role = existing_override
            else:
                tenant_role = Role(
                    restaurant_id=rest_id,
                    name=role.name,
                    description=(payload.description if payload.description is not None else role.description) or "",
                )
                db.add(tenant_role)
                db.flush()
                # Migrate existing users in this restaurant who pointed to the system role
                db.query(User).filter(
                    User.restaurant_id == rest_id,
                    User.is_deleted == False,
                    (User.role_id == role.id) | ((User.role_id.is_(None)) & (User.role == role.name)),
                ).update({User.role_id: tenant_role.id}, synchronize_session=False)
                # Copy existing permissions if payload didn't specify them
                if payload.permission_areas is None:
                    for rp in role.role_permissions:
                        if not rp.is_deleted:
                            db.add(RolePermission(role_id=tenant_role.id, permission_id=rp.permission_id))
                role = tenant_role
        elif payload.name is not None:
            new_name = payload.name.strip()
            dup = (
                db.query(Role)
                .filter(
                    Role.id != role.id,
                    Role.is_deleted == False,
                    func.lower(Role.name) == new_name.lower(),
                    (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
                )
                .first()
            )
            if dup:
                raise ConflictException(f"Role '{new_name}' already exists")
            role.name = new_name

        if payload.description is not None:
            role.description = payload.description.strip()

        if payload.permission_areas is not None:
            self._sync_role_permissions(
                db, role, payload.permission_areas, user.role == UserRole.SUPER_ADMIN.value
            )

        db.commit()
        reloaded = (
            db.query(Role)
            .options(joinedload(Role.role_permissions).joinedload(RolePermission.permission))
            .filter(Role.id == role.id)
            .first()
        )
        return self._to_role_response(db, reloaded, rest_id)

    def delete_role(self, db: Session, user: User, role_id: int) -> None:
        rest_id = self._resolve_restaurant_id(user)
        role = (
            db.query(Role)
            .filter(Role.id == role_id, Role.is_deleted == False)
            .first()
        )
        if not role or (role.restaurant_id is not None and role.restaurant_id != rest_id):
            raise NotFoundException("Role not found")
        if role.restaurant_id is None or role.name in (
            UserRole.SUPER_ADMIN.value,
            UserRole.RESTAURANT_OWNER.value,
            UserRole.BRANCH_MANAGER.value,
            UserRole.STAFF.value,
        ):
            raise BadRequestException("Built-in system roles cannot be deleted")

        assigned_count = (
            db.query(func.count(User.id))
            .filter(
                User.restaurant_id == rest_id,
                User.role_id == role.id,
                User.is_deleted == False,
            )
            .scalar()
            or 0
        )
        if assigned_count > 0:
            raise ConflictException(
                f"Cannot delete role '{role.name}' while {assigned_count} user(s) are assigned to it"
            )

        role.is_deleted = True
        db.commit()
