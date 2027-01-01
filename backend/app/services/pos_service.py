from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
import hashlib
import hmac
import logging
import secrets
from uuid import uuid4
from zoneinfo import ZoneInfo

logger = logging.getLogger(__name__)

from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import (
    AuthorizationException,
    BadRequestException,
    ConflictException,
    NotFoundException,
)
from app.core.security import get_password_hash
from app.core.settings import settings
from app.models.branch import Branch
from app.models.category import Category
from app.models.enums import UserRole, UserStatus
from app.models.menu import Menu, MenuItem
from app.models.modifier import (
    ModifierGroup,
    ModifierOption,
    PosOrderItemModifier,
    ProductModifierGroup,
)
from app.models.campaign import RestaurantSmsSettings
from app.models.pos import (
    Customer,
    DiscountApprovalRequest,
    PosBusinessDay,
    PosOrder,
    PosOrderItem,
    PosOtpApproverConfig,
    PrintStation,
)
from app.models.rbac import Permission, RolePermission
from app.models.user import RefreshToken, User, UserBranch
from app.api.permissions import POS_APPROVE_OTP
from app.services.campaign_service import campaign_service
from app.services.sms_service import calculate_sms_segments, normalize_lk_phone
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.schemas.pos import (
    BusinessDayCloseRequest,
    BusinessDayOpenRequest,
    CustomerCreate,
    CustomerUpdate,
    DiscountOtpRequest,
    DiscountOtpVerifyRequest,
    PosCheckoutRequest,
    PosHoldOrderRequest,
    PrintStationCreate,
    PrintStationUpdate,
    StaffUserCreate,
    StaffUserUpdate,
)
from app.services.inventory_service import InventoryService
from app.services.sms_service import SmsService

inventory_service = InventoryService()
sms_service = SmsService()


def _hash_otp(otp: str, branch_id: int | None = None) -> str:
    msg = f"{branch_id or 0}:{otp}".encode("utf-8")
    return hmac.new(settings.JWT_SECRET_KEY.encode("utf-8"), msg, hashlib.sha256).hexdigest()


def _mask_phone(phone: str) -> str:
    cleaned = phone.strip()
    if len(cleaned) <= 4:
        return "****"
    return f"{'*' * (len(cleaned) - 4)}{cleaned[-4:]}"


def resolve_print_stations(product: Product, category: Category | None) -> list[str]:
    if product.print_stations:
        return list(product.print_stations)
    if product.print_station:
        return [product.print_station]
    if category and category.print_stations:
        return list(category.print_stations)
    if category and category.print_station:
        return [category.print_station]
    return []


class PosService:
    def _verify_branch_access(self, db: Session, branch_id: int, current_user: User) -> Branch:
        branch = (
            db.query(Branch)
            .filter(Branch.id == branch_id, Branch.is_deleted == False)
            .first()
        )
        if not branch:
            raise NotFoundException("Branch not found")
        if (
            current_user.role != UserRole.SUPER_ADMIN.value
            and branch.restaurant_id != current_user.restaurant_id
        ):
            raise AuthorizationException("Access denied for this branch")
        if current_user.role not in (UserRole.SUPER_ADMIN.value, UserRole.RESTAURANT_OWNER.value):
            from app.models.user import UserBranch

            assigned_ids = [
                row[0]
                for row in db.query(UserBranch.branch_id)
                .filter(
                    UserBranch.user_id == current_user.id,
                    UserBranch.is_deleted.is_(False),
                )
                .all()
            ]
            if assigned_ids and branch_id not in assigned_ids:
                raise AuthorizationException("You are not assigned to this branch")
        return branch

    def _get_restaurant_id(self, current_user: User) -> int:
        if not current_user.restaurant_id:
            raise BadRequestException("User is not associated with a restaurant")
        return current_user.restaurant_id

    # ----------------- Catalog for POS -----------------
    def get_pos_catalog(
        self, db: Session, current_user: User, branch_id: int, menu_id: int | None = None
    ) -> dict:
        branch = self._verify_branch_access(db, branch_id, current_user)
        menus = (
            db.query(Menu)
            .filter(
                Menu.branch_id == branch_id,
                Menu.status == "ACTIVE",
                Menu.is_deleted == False,
            )
            .order_by(Menu.is_base_menu.desc(), Menu.created_at.asc())
            .all()
        )
        selected_menu = None
        if menu_id:
            selected_menu = next((m for m in menus if m.id == menu_id), None)
        if not selected_menu and menus:
            selected_menu = menus[0]

        categories = (
            db.query(Category)
            .filter(
                Category.branch_id == branch_id,
                Category.status == "ACTIVE",
                Category.is_deleted == False,
            )
            .order_by(Category.sort_order.asc(), Category.created_at.asc())
            .all()
        )

        items_data = []
        if selected_menu:
            menu_items = (
                db.query(MenuItem)
                .join(Product, MenuItem.product_id == Product.id)
                .filter(
                    MenuItem.menu_id == selected_menu.id,
                    MenuItem.available == True,
                    MenuItem.is_deleted == False,
                    Product.available == True,
                    Product.is_deleted == False,
                )
                .order_by(MenuItem.sort_order.asc(), Product.name.asc())
                .all()
            )
            from app.services.modifier_service import modifier_service

            product_ids = [mi.product_id for mi in menu_items]
            modifier_groups_by_product: dict[int, list[dict]] = {}
            if product_ids:
                links = (
                    db.query(ProductModifierGroup)
                    .options(
                        joinedload(ProductModifierGroup.modifier_group)
                        .joinedload(ModifierGroup.options)
                        .joinedload(ModifierOption.inventory_item),
                        joinedload(ProductModifierGroup.modifier_group)
                        .joinedload(ModifierGroup.options)
                        .joinedload(ModifierOption.uom),
                        joinedload(ProductModifierGroup.modifier_group).joinedload(ModifierGroup.product_links),
                    )
                    .filter(ProductModifierGroup.product_id.in_(product_ids))
                    .order_by(ProductModifierGroup.sort_order.asc(), ProductModifierGroup.id.asc())
                    .all()
                )
                for link in links:
                    g = link.modifier_group
                    if not g or g.is_deleted or not g.is_active:
                        continue
                    formatted = modifier_service.format_group(g, active_options_only=True)
                    if formatted["options"]:
                        modifier_groups_by_product.setdefault(link.product_id, []).append(formatted)

            for mi in menu_items:
                prod = mi.product
                cat = prod.category
                items_data.append(
                    {
                        "menu_item_id": mi.id,
                        "product_id": prod.id,
                        "name": prod.name,
                        "product_type": prod.product_type,
                        "category_id": prod.category_id,
                        "category_name": cat.name if cat else "",
                        "price": float(mi.price),
                        "image": prod.image or "",
                        "resolved_print_stations": resolve_print_stations(prod, cat),
                        "modifier_groups": modifier_groups_by_product.get(prod.id, []),
                    }
                )

        stations = self.list_print_stations(db, current_user, branch_id)
        return {
            "branch": {"id": branch.id, "name": branch.name},
            "menus": [
                {
                    "id": m.id,
                    "name": m.name,
                    "is_base_menu": m.is_base_menu,
                    "apply_service_charge": bool(
                        True if m.apply_service_charge is None else m.apply_service_charge
                    ),
                }
                for m in menus
            ],
            "active_menu_id": selected_menu.id if selected_menu else None,
            "categories": [
                {
                    "id": c.id,
                    "name": c.name,
                    "category_type": c.category_type,
                    "print_stations": c.print_stations or [],
                }
                for c in categories
            ],
            "print_stations": stations,
            "service_charge_percent": float(branch.service_charge_percent or 0),
            "items": items_data,
        }

    # ----------------- Customers -----------------
    def list_customers(
        self,
        db: Session,
        current_user: User,
        search: str | None = None,
        skip: int = 0,
        limit: int | None = None,
    ) -> list[Customer] | tuple[int, list[Customer]]:
        rest_id = self._get_restaurant_id(current_user)
        q = db.query(Customer).filter(
            Customer.restaurant_id == rest_id, Customer.is_deleted == False
        )
        if search and search.strip():
            term = f"%{search.strip()}%"
            q = q.filter(or_(Customer.name.ilike(term), Customer.phone.ilike(term)))
        ordered = q.order_by(Customer.created_at.desc(), Customer.id.desc())
        if limit is not None:
            total = ordered.count()
            return total, ordered.offset(skip).limit(limit).all()
        return ordered.all()

    def create_customer(
        self, db: Session, current_user: User, payload: CustomerCreate
    ) -> Customer:
        rest_id = self._get_restaurant_id(current_user)
        if payload.branch_id:
            self._verify_branch_access(db, payload.branch_id, current_user)

        existing = (
            db.query(Customer)
            .filter(
                Customer.restaurant_id == rest_id,
                Customer.phone == payload.phone.strip(),
                Customer.is_deleted == False,
            )
            .first()
        )
        if existing:
            # Update name if changed on quick POS registration
            existing.name = payload.name.strip()
            existing.sms_opt_in = payload.sms_opt_in
            db.commit()
            db.refresh(existing)
            return existing

        cust = Customer(
            restaurant_id=rest_id,
            branch_id=payload.branch_id,
            name=payload.name.strip(),
            phone=payload.phone.strip(),
            notes=payload.notes or "",
            sms_opt_in=payload.sms_opt_in,
            is_active=True,
        )
        db.add(cust)
        db.commit()
        db.refresh(cust)
        return cust

    def update_customer(
        self, db: Session, current_user: User, customer_id: int, payload: CustomerUpdate
    ) -> Customer:
        rest_id = self._get_restaurant_id(current_user)
        cust = (
            db.query(Customer)
            .filter(
                Customer.id == customer_id,
                Customer.restaurant_id == rest_id,
                Customer.is_deleted == False,
            )
            .first()
        )
        if not cust:
            raise NotFoundException("Customer not found")

        if payload.name is not None:
            cust.name = payload.name.strip()
        if payload.phone is not None:
            cust.phone = payload.phone.strip()
        if payload.notes is not None:
            cust.notes = payload.notes
        if payload.sms_opt_in is not None:
            cust.sms_opt_in = payload.sms_opt_in
        if payload.is_active is not None:
            cust.is_active = payload.is_active

        db.commit()
        db.refresh(cust)
        return cust

    def delete_customer(self, db: Session, current_user: User, customer_id: int) -> None:
        rest_id = self._get_restaurant_id(current_user)
        cust = (
            db.query(Customer)
            .filter(
                Customer.id == customer_id,
                Customer.restaurant_id == rest_id,
                Customer.is_deleted == False,
            )
            .first()
        )
        if not cust:
            raise NotFoundException("Customer not found")
        cust.is_deleted = True
        db.commit()

    # ----------------- Staff / Users Management -----------------
    @staticmethod
    def _is_owner_or_super_admin(user: User) -> bool:
        return user.role in (UserRole.RESTAURANT_OWNER.value, UserRole.SUPER_ADMIN.value)

    @staticmethod
    def _revoke_user_refresh_tokens(db: Session, user_id: int) -> None:
        now = datetime.now(timezone.utc)
        db.query(RefreshToken).filter(
            RefreshToken.user_id == user_id,
            RefreshToken.is_deleted == False,
        ).update(
            {"is_deleted": True, "expires_at": now, "updated_at": now},
            synchronize_session=False,
        )

    def _resolve_staff_role(
        self,
        db: Session,
        rest_id: int,
        role_id: int | None,
        role_str: str | None,
        actor: User | None = None,
    ) -> tuple[str, int | None]:
        from app.models.rbac import Role

        resolved_name: str | None = None
        resolved_id: int | None = None

        if role_id is not None:
            role_obj = (
                db.query(Role)
                .filter(
                    Role.id == role_id,
                    Role.is_deleted == False,
                    (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
                )
                .first()
            )
            if not role_obj or role_obj.name == UserRole.SUPER_ADMIN.value:
                raise NotFoundException("Selected role not found")
            resolved_name, resolved_id = role_obj.name, role_obj.id
        else:
            target_name = (role_str or "STAFF").strip()
            role_obj = (
                db.query(Role)
                .filter(
                    Role.name == target_name,
                    Role.is_deleted == False,
                    (Role.restaurant_id == rest_id) | (Role.restaurant_id.is_(None)),
                )
                .first()
            )
            if role_obj and role_obj.name != UserRole.SUPER_ADMIN.value:
                resolved_name, resolved_id = role_obj.name, role_obj.id
            elif target_name in (
                UserRole.RESTAURANT_OWNER.value,
                UserRole.BRANCH_MANAGER.value,
                UserRole.STAFF.value,
            ):
                resolved_name, resolved_id = target_name, None
            else:
                raise BadRequestException(f"Invalid role: {target_name}")

        if (
            resolved_name == UserRole.RESTAURANT_OWNER.value
            and actor is not None
            and not self._is_owner_or_super_admin(actor)
        ):
            raise AuthorizationException("Only a Restaurant Owner can assign the Restaurant Owner role")

        return resolved_name, resolved_id

    def _sync_user_branches(
        self, db: Session, user: User, rest_id: int, branch_ids: list[int]
    ) -> None:
        from app.models.user import UserBranch

        unique_ids = sorted({int(bid) for bid in branch_ids if bid})
        if unique_ids:
            valid_rows = (
                db.query(Branch.id)
                .filter(
                    Branch.id.in_(unique_ids),
                    Branch.restaurant_id == rest_id,
                    Branch.is_deleted.is_(False),
                )
                .all()
            )
            valid_ids = {row[0] for row in valid_rows}
            missing = set(unique_ids) - valid_ids
            if missing:
                raise BadRequestException("One or more selected branches do not belong to this restaurant")

        existing = (
            db.query(UserBranch)
            .filter(UserBranch.user_id == user.id)
            .all()
        )
        existing_map = {link.branch_id: link for link in existing}
        target_set = set(unique_ids)

        for link in existing:
            if link.branch_id in target_set:
                link.is_deleted = False
            else:
                link.is_deleted = True

        for bid in unique_ids:
            if bid not in existing_map:
                db.add(UserBranch(user_id=user.id, branch_id=bid))

    def _format_staff_user(self, u: User) -> dict:
        active_links = [
            link
            for link in (u.branch_links or [])
            if not link.is_deleted and link.branch and not link.branch.is_deleted
        ]
        active_links.sort(key=lambda l: l.branch.name)
        return {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "phone": u.phone,
            "role": u.role,
            "role_id": u.role_id,
            "role_name": u.role_rel.name if u.role_rel else u.role,
            "branch_ids": [link.branch_id for link in active_links],
            "branch_names": [link.branch.name for link in active_links],
            "status": u.status,
            "restaurant_id": u.restaurant_id,
            "created_at": u.created_at,
        }

    def list_staff_users(
        self,
        db: Session,
        current_user: User,
        search: str | None = None,
        role_id: int | None = None,
        skip: int = 0,
        limit: int | None = None,
    ) -> list[dict] | tuple[int, list[dict]]:
        rest_id = self._get_restaurant_id(current_user)
        q = db.query(User).filter(User.restaurant_id == rest_id, User.is_deleted == False)
        if role_id is not None:
            q = q.filter(User.role_id == role_id)
        if search and search.strip():
            term = f"%{search.strip()}%"
            q = q.filter(
                or_(User.name.ilike(term), User.email.ilike(term), User.phone.ilike(term))
            )
        ordered = q.order_by(User.created_at.desc(), User.id.desc())
        if limit is not None:
            total = ordered.count()
            users = ordered.offset(skip).limit(limit).all()
            return total, [self._format_staff_user(u) for u in users]
        users = ordered.all()
        return [self._format_staff_user(u) for u in users]

    def create_staff_user(
        self, db: Session, current_user: User, payload: StaffUserCreate
    ) -> dict:
        rest_id = self._get_restaurant_id(current_user)
        existing = db.query(User).filter(User.email == payload.email.lower()).first()
        if existing and not existing.is_deleted:
            raise ConflictException("A user with this username/email already exists")
        if existing and existing.is_deleted:
            suffix = f"__deleted_{existing.id}"
            existing.email = f"{existing.email[: 255 - len(suffix)]}{suffix}"
            db.flush()

        resolved_role, resolved_role_id = self._resolve_staff_role(
            db, rest_id, payload.role_id, payload.role, actor=current_user
        )

        user = User(
            name=payload.name.strip(),
            email=payload.email.lower(),
            phone=payload.phone.strip() if payload.phone else None,
            password_hash=get_password_hash(payload.password),
            role=resolved_role,
            role_id=resolved_role_id,
            status=UserStatus.ACTIVE.value,
            restaurant_id=rest_id,
        )
        db.add(user)
        db.flush()
        if payload.branch_ids:
            self._sync_user_branches(db, user, rest_id, payload.branch_ids)
        db.commit()
        db.refresh(user)
        return self._format_staff_user(user)

    def update_staff_user(
        self, db: Session, current_user: User, user_id: int, payload: StaffUserUpdate
    ) -> dict:
        rest_id = self._get_restaurant_id(current_user)
        user = (
            db.query(User)
            .filter(
                User.id == user_id,
                User.restaurant_id == rest_id,
                User.is_deleted == False,
            )
            .first()
        )
        if not user:
            raise NotFoundException("User not found")

        tenant = db.query(Restaurant).filter(Restaurant.id == rest_id).first()
        is_target_owner = user.role == UserRole.RESTAURANT_OWNER.value or (
            tenant is not None and tenant.owner_id == user.id
        )
        if is_target_owner and not self._is_owner_or_super_admin(current_user):
            raise AuthorizationException("Only a Restaurant Owner can modify an owner account")

        revoke_sessions = False
        if payload.name is not None:
            user.name = payload.name.strip()
        if payload.email is not None:
            user.email = payload.email.lower()
        if payload.phone is not None:
            user.phone = payload.phone.strip() or None
        if payload.password:
            user.password_hash = get_password_hash(payload.password)
            revoke_sessions = True
        if payload.role_id is not None or payload.role is not None:
            resolved_role, resolved_role_id = self._resolve_staff_role(
                db, rest_id, payload.role_id, payload.role, actor=current_user
            )
            if (
                tenant is not None
                and tenant.owner_id == user.id
                and resolved_role != UserRole.RESTAURANT_OWNER.value
            ):
                raise AuthorizationException("Cannot demote the primary restaurant owner account")
            if user.role != resolved_role or user.role_id != resolved_role_id:
                revoke_sessions = True
            user.role = resolved_role
            user.role_id = resolved_role_id
        if payload.branch_ids is not None:
            self._sync_user_branches(db, user, rest_id, payload.branch_ids)
        if payload.status is not None:
            if (
                tenant is not None
                and tenant.owner_id == user.id
                and payload.status != UserStatus.ACTIVE.value
            ):
                raise AuthorizationException("Cannot suspend the primary restaurant owner account")
            user.status = payload.status
            if payload.status != UserStatus.ACTIVE.value:
                revoke_sessions = True

        if revoke_sessions:
            self._revoke_user_refresh_tokens(db, user.id)

        db.commit()
        db.refresh(user)
        return self._format_staff_user(user)

    def delete_staff_user(self, db: Session, current_user: User, user_id: int) -> None:
        rest_id = self._get_restaurant_id(current_user)
        if user_id == current_user.id:
            raise BadRequestException("You cannot delete your own account")
        user = (
            db.query(User)
            .filter(
                User.id == user_id,
                User.restaurant_id == rest_id,
                User.is_deleted == False,
            )
            .first()
        )
        if not user:
            raise NotFoundException("User not found")
        tenant = db.query(Restaurant).filter(Restaurant.id == rest_id).first()
        if tenant is not None and tenant.owner_id == user.id:
            raise AuthorizationException("Cannot delete the primary restaurant owner account")
        if user.role == UserRole.RESTAURANT_OWNER.value and not self._is_owner_or_super_admin(current_user):
            raise AuthorizationException("Only a Restaurant Owner can delete an owner account")
        suffix = f"__deleted_{user.id}"
        user.email = f"{user.email[: 255 - len(suffix)]}{suffix}"
        user.status = UserStatus.SUSPENDED.value
        user.is_deleted = True
        self._revoke_user_refresh_tokens(db, user.id)
        db.commit()

    def bulk_assign_role(
        self, db: Session, current_user: User, user_ids: list[int], role_id: int
    ) -> dict:
        rest_id = self._get_restaurant_id(current_user)
        resolved_role, resolved_role_id = self._resolve_staff_role(
            db, rest_id, role_id, None, actor=current_user
        )
        tenant = db.query(Restaurant).filter(Restaurant.id == rest_id).first()
        users = (
            db.query(User)
            .filter(
                User.id.in_(user_ids),
                User.restaurant_id == rest_id,
                User.is_deleted == False,
            )
            .all()
        )
        for u in users:
            is_target_owner = u.role == UserRole.RESTAURANT_OWNER.value or (
                tenant is not None and tenant.owner_id == u.id
            )
            if is_target_owner and not self._is_owner_or_super_admin(current_user):
                raise AuthorizationException("Only a Restaurant Owner can modify an owner account")
            if (
                tenant is not None
                and tenant.owner_id == u.id
                and resolved_role != UserRole.RESTAURANT_OWNER.value
            ):
                raise AuthorizationException("Cannot demote the primary restaurant owner account")
            u.role = resolved_role
            u.role_id = resolved_role_id
        db.commit()
        return {
            "updated_count": len(users),
            "role_id": resolved_role_id,
            "role_name": resolved_role,
        }

    # ----------------- Print Stations & Routing -----------------
    def list_print_stations(
        self, db: Session, current_user: User, branch_id: int
    ) -> list[dict]:
        self._verify_branch_access(db, branch_id, current_user)
        stations = (
            db.query(PrintStation)
            .filter(PrintStation.branch_id == branch_id, PrintStation.is_deleted == False)
            .order_by(PrintStation.name.asc())
            .all()
        )
        return [
            {
                "id": s.id,
                "restaurant_id": s.restaurant_id,
                "branch_id": s.branch_id,
                "code": s.code,
                "name": s.name,
                "description": s.description or "",
                "is_default": s.is_default,
                "is_active": s.is_active,
            }
            for s in stations
        ]

    def create_print_station(
        self, db: Session, current_user: User, payload: PrintStationCreate
    ) -> PrintStation:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        code = payload.code.strip().upper().replace(" ", "_")
        existing = (
            db.query(PrintStation)
            .filter(
                PrintStation.branch_id == payload.branch_id,
                PrintStation.code == code,
                PrintStation.is_deleted == False,
            )
            .first()
        )
        if existing:
            raise ConflictException(f"Print station code '{code}' already exists")

        station = PrintStation(
            restaurant_id=branch.restaurant_id,
            branch_id=payload.branch_id,
            code=code,
            name=payload.name.strip(),
            description=payload.description or "",
            is_default=payload.is_default,
            is_active=payload.is_active,
        )
        db.add(station)
        db.commit()
        db.refresh(station)
        return station

    def update_print_station(
        self, db: Session, current_user: User, station_id: int, payload: PrintStationUpdate
    ) -> PrintStation:
        station = (
            db.query(PrintStation)
            .filter(PrintStation.id == station_id, PrintStation.is_deleted == False)
            .first()
        )
        if not station:
            raise NotFoundException("Print station not found")
        self._verify_branch_access(db, station.branch_id, current_user)

        if payload.code is not None:
            station.code = payload.code.strip().upper().replace(" ", "_")
        if payload.name is not None:
            station.name = payload.name.strip()
        if payload.description is not None:
            station.description = payload.description
        if payload.is_default is not None:
            station.is_default = payload.is_default
        if payload.is_active is not None:
            station.is_active = payload.is_active

        db.commit()
        db.refresh(station)
        return station

    def delete_print_station(
        self, db: Session, current_user: User, station_id: int
    ) -> None:
        station = (
            db.query(PrintStation)
            .filter(PrintStation.id == station_id, PrintStation.is_deleted == False)
            .first()
        )
        if not station:
            raise NotFoundException("Print station not found")
        self._verify_branch_access(db, station.branch_id, current_user)

        # Clean up station code from categories & products in this branch
        cats = db.query(Category).filter(Category.branch_id == station.branch_id).all()
        for c in cats:
            if c.print_stations and station.code in c.print_stations:
                c.print_stations = [s for s in c.print_stations if s != station.code]
        prods = db.query(Product).filter(Product.branch_id == station.branch_id).all()
        for p in prods:
            if p.print_stations and station.code in p.print_stations:
                p.print_stations = [s for s in p.print_stations if s != station.code]

        station.is_deleted = True
        db.commit()

    def get_print_routing(self, db: Session, current_user: User, branch_id: int) -> dict:
        stations = self.list_print_stations(db, current_user, branch_id)
        categories = (
            db.query(Category)
            .filter(Category.branch_id == branch_id, Category.is_deleted == False)
            .order_by(Category.sort_order.asc(), Category.name.asc())
            .all()
        )
        products = (
            db.query(Product)
            .filter(Product.branch_id == branch_id, Product.is_deleted == False)
            .order_by(Product.name.asc())
            .all()
        )
        return {
            "stations": stations,
            "categories": [
                {
                    "id": c.id,
                    "name": c.name,
                    "category_type": c.category_type,
                    "print_stations": c.print_stations or [],
                }
                for c in categories
            ],
            "products": [
                {
                    "id": p.id,
                    "name": p.name,
                    "product_type": p.product_type,
                    "category_id": p.category_id,
                    "category_name": p.category.name if p.category else "",
                    "print_stations": p.print_stations or [],
                    "resolved_print_stations": resolve_print_stations(p, p.category),
                }
                for p in products
            ],
        }

    def assign_category_print_stations(
        self, db: Session, current_user: User, category_id: int, print_stations: list[str]
    ) -> dict:
        cat = (
            db.query(Category)
            .filter(Category.id == category_id, Category.is_deleted == False)
            .first()
        )
        if not cat:
            raise NotFoundException("Category not found")
        self._verify_branch_access(db, cat.branch_id, current_user)
        cleaned = list(dict.fromkeys(s.strip().upper() for s in print_stations if s.strip()))
        cat.print_stations = cleaned
        cat.print_station = cleaned[0] if cleaned else None
        db.commit()
        return {"id": cat.id, "name": cat.name, "print_stations": cat.print_stations}

    def assign_product_print_stations(
        self, db: Session, current_user: User, product_id: int, print_stations: list[str]
    ) -> dict:
        prod = (
            db.query(Product)
            .filter(Product.id == product_id, Product.is_deleted == False)
            .first()
        )
        if not prod:
            raise NotFoundException("Product not found")
        self._verify_branch_access(db, prod.branch_id, current_user)
        cleaned = list(dict.fromkeys(s.strip().upper() for s in print_stations if s.strip()))
        prod.print_stations = cleaned
        prod.print_station = cleaned[0] if cleaned else None
        db.commit()
        return {
            "id": prod.id,
            "name": prod.name,
            "print_stations": prod.print_stations,
            "resolved_print_stations": resolve_print_stations(prod, prod.category),
        }

    # ----------------- Discount Approval OTP -----------------
    @staticmethod
    def _infer_otp_action(reason: str | None) -> str:
        r = (reason or "").strip()
        if r.startswith("VOID_BILL:"):
            return "VOID_BILL"
        if r.startswith("REDUCE_PRINTED_ITEM:"):
            return "REDUCE_PRINTED_ITEM"
        return "DISCOUNT"

    @staticmethod
    def _config_allows_action(cfg: PosOtpApproverConfig, action: str) -> bool:
        if action == "VOID_BILL":
            return bool(cfg.allow_void)
        if action == "REDUCE_PRINTED_ITEM":
            return bool(cfg.allow_reduce_printed)
        return bool(cfg.allow_discount)

    def _user_has_branch_access(self, db: Session, user: User, branch_id: int) -> bool:
        if user.role in (UserRole.RESTAURANT_OWNER.value, UserRole.SUPER_ADMIN.value):
            return True
        link = (
            db.query(UserBranch)
            .filter(
                UserBranch.user_id == user.id,
                UserBranch.branch_id == branch_id,
                UserBranch.is_deleted == False,
            )
            .first()
        )
        return link is not None

    def _get_role_eligible_approvers(self, db: Session, branch: Branch) -> list[User]:
        perm = (
            db.query(Permission)
            .filter(Permission.area == POS_APPROVE_OTP, Permission.is_deleted == False)
            .first()
        )
        role_ids_with_perm: set[int] = set()
        if perm:
            links = (
                db.query(RolePermission.role_id)
                .filter(
                    RolePermission.permission_id == perm.id,
                    RolePermission.is_deleted == False,
                )
                .all()
            )
            role_ids_with_perm = {row[0] for row in links}

        candidates = (
            db.query(User)
            .filter(
                User.restaurant_id == branch.restaurant_id,
                User.status == UserStatus.ACTIVE.value,
                User.is_deleted == False,
            )
            .all()
        )
        eligible: list[User] = []
        for u in candidates:
            if not u.phone:
                continue
            if not self._user_has_branch_access(db, u, branch.id):
                continue
            if u.role_id is not None and role_ids_with_perm:
                if u.role_id in role_ids_with_perm:
                    eligible.append(u)
            elif u.role in (UserRole.RESTAURANT_OWNER.value, UserRole.BRANCH_MANAGER.value):
                eligible.append(u)
        return eligible

    def _send_otp_sms_for_restaurant(
        self, db: Session, restaurant_id: int, phone: str, message: str
    ) -> None:
        creds = campaign_service.resolve_campaign_credentials(db, restaurant_id)
        mode = creds.get("mode")
        if mode == "platform_managed":
            segments = max(1, calculate_sms_segments(message))
            sms_cfg = (
                db.query(RestaurantSmsSettings)
                .filter(RestaurantSmsSettings.restaurant_id == restaurant_id)
                .first()
            )
            if not sms_cfg or sms_cfg.platform_sms_quota < segments:
                raise BadRequestException(
                    "Insufficient platform SMS quota to send OTP. Please ask the administrator to refill your quota."
                )
            res = sms_service.send_bulk_sms(
                [phone],
                message,
                token=creds.get("token"),
                sender_id=creds.get("sender_id"),
                allow_env_fallback=False,
            )
            if not res.get("ok"):
                raise BadRequestException(res.get("error") or "Failed to send OTP SMS")
            sms_cfg.platform_sms_quota = max(0, int(sms_cfg.platform_sms_quota) - segments)
            sms_cfg.platform_sms_used = int(sms_cfg.platform_sms_used) + segments
            db.commit()
            return

        if mode in ("tenant", "platform_fallback"):
            res = sms_service.send_bulk_sms(
                [phone],
                message,
                token=creds.get("token"),
                sender_id=creds.get("sender_id"),
                allow_env_fallback=False,
            )
            if not res.get("ok"):
                raise BadRequestException(res.get("error") or "Failed to send OTP SMS")
            return

        # Unconfigured restaurant settings fallback (preserves dev/test simulation)
        sms_service.send_sms(phone, message)

    def _format_otp_approver_config(self, cfg: PosOtpApproverConfig) -> dict:
        phone_val = (cfg.user.phone if cfg.target_type == "USER" and cfg.user else cfg.phone) or ""
        return {
            "id": cfg.id,
            "restaurant_id": cfg.restaurant_id,
            "branch_id": cfg.branch_id,
            "branch_name": cfg.branch.name if cfg.branch else "",
            "target_type": cfg.target_type,
            "user_id": cfg.user_id,
            "user_name": cfg.user.name if cfg.user else None,
            "user_role": cfg.user.role if cfg.user else None,
            "label": cfg.label,
            "phone": phone_val,
            "masked_phone": _mask_phone(phone_val),
            "allow_discount": bool(cfg.allow_discount),
            "allow_void": bool(cfg.allow_void),
            "allow_reduce_printed": bool(cfg.allow_reduce_printed),
            "is_active": bool(cfg.is_active),
        }

    def list_otp_approver_configs(
        self, db: Session, current_user: User, branch_id: int
    ) -> dict:
        branch = self._verify_branch_access(db, branch_id, current_user)
        configs = (
            db.query(PosOtpApproverConfig)
            .filter(
                PosOtpApproverConfig.restaurant_id == branch.restaurant_id,
                PosOtpApproverConfig.branch_id == branch.id,
                PosOtpApproverConfig.is_deleted == False,
            )
            .order_by(PosOtpApproverConfig.id.desc())
            .all()
        )
        role_users = self._get_role_eligible_approvers(db, branch)
        return {
            "configs": [self._format_otp_approver_config(c) for c in configs],
            "role_approvers": [
                {
                    "user_id": u.id,
                    "name": u.name,
                    "role": u.role_rel.name if u.role_rel else u.role,
                    "masked_phone": _mask_phone(u.phone or ""),
                }
                for u in role_users
            ],
        }

    def create_otp_approver_config(
        self, db: Session, current_user: User, payload
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        target_type = payload.target_type
        label = (payload.label or "").strip()
        phone = ""
        user_id = None

        if target_type == "USER":
            if not payload.user_id:
                raise BadRequestException("user_id is required when target_type is USER")
            user = (
                db.query(User)
                .filter(
                    User.id == payload.user_id,
                    User.restaurant_id == branch.restaurant_id,
                    User.status == UserStatus.ACTIVE.value,
                    User.is_deleted == False,
                )
                .first()
            )
            if not user:
                raise NotFoundException("User not found in this restaurant")
            if not user.phone:
                raise BadRequestException("Selected user does not have a registered phone number")
            dup = (
                db.query(PosOtpApproverConfig)
                .filter(
                    PosOtpApproverConfig.branch_id == branch.id,
                    PosOtpApproverConfig.target_type == "USER",
                    PosOtpApproverConfig.user_id == user.id,
                    PosOtpApproverConfig.is_deleted == False,
                )
                .first()
            )
            if dup:
                raise ConflictException("This user is already configured as an OTP approver for this branch")
            user_id = user.id
            label = label or user.name
        else:
            norm_phone = normalize_lk_phone(payload.phone or "")
            if not norm_phone:
                raise BadRequestException("Please enter a valid phone number")
            if not label:
                raise BadRequestException("Please enter a label for this phone number")
            phone = norm_phone

        cfg = PosOtpApproverConfig(
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            target_type=target_type,
            user_id=user_id,
            label=label,
            phone=phone,
            allow_discount=bool(payload.allow_discount),
            allow_void=bool(payload.allow_void),
            allow_reduce_printed=bool(payload.allow_reduce_printed),
            is_active=bool(payload.is_active),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
        return self._format_otp_approver_config(cfg)

    def update_otp_approver_config(
        self, db: Session, current_user: User, config_id: int, payload
    ) -> dict:
        cfg = (
            db.query(PosOtpApproverConfig)
            .filter(
                PosOtpApproverConfig.id == config_id,
                PosOtpApproverConfig.is_deleted == False,
            )
            .first()
        )
        if not cfg:
            raise NotFoundException("OTP approver config not found")
        self._verify_branch_access(db, cfg.branch_id, current_user)

        if payload.label is not None:
            cfg.label = payload.label.strip() or cfg.label
        if payload.phone is not None and cfg.target_type == "PHONE":
            norm_phone = normalize_lk_phone(payload.phone)
            if not norm_phone:
                raise BadRequestException("Please enter a valid phone number")
            cfg.phone = norm_phone
        if payload.allow_discount is not None:
            cfg.allow_discount = bool(payload.allow_discount)
        if payload.allow_void is not None:
            cfg.allow_void = bool(payload.allow_void)
        if payload.allow_reduce_printed is not None:
            cfg.allow_reduce_printed = bool(payload.allow_reduce_printed)
        if payload.is_active is not None:
            cfg.is_active = bool(payload.is_active)

        db.commit()
        db.refresh(cfg)
        return self._format_otp_approver_config(cfg)

    def delete_otp_approver_config(
        self, db: Session, current_user: User, config_id: int
    ) -> dict:
        cfg = (
            db.query(PosOtpApproverConfig)
            .filter(
                PosOtpApproverConfig.id == config_id,
                PosOtpApproverConfig.is_deleted == False,
            )
            .first()
        )
        if not cfg:
            raise NotFoundException("OTP approver config not found")
        self._verify_branch_access(db, cfg.branch_id, current_user)
        cfg.is_deleted = True
        cfg.deleted_at = datetime.now(timezone.utc)
        db.commit()
        return {"id": config_id, "deleted": True}

    def list_discount_approvers(
        self, db: Session, current_user: User, branch_id: int, action: str | None = None
    ) -> list[dict]:
        branch = self._verify_branch_access(db, branch_id, current_user)
        normalized_action = (action or "").strip().upper() or None
        results: list[dict] = []
        seen_user_ids: set[int] = set()

        # 1. Explicit branch-level configs (USER and PHONE)
        configs = (
            db.query(PosOtpApproverConfig)
            .filter(
                PosOtpApproverConfig.restaurant_id == branch.restaurant_id,
                PosOtpApproverConfig.branch_id == branch.id,
                PosOtpApproverConfig.is_active == True,
                PosOtpApproverConfig.is_deleted == False,
            )
            .all()
        )
        for cfg in configs:
            if normalized_action and not self._config_allows_action(cfg, normalized_action):
                continue
            if cfg.target_type == "USER":
                u = cfg.user
                if not u or u.is_deleted or u.status != UserStatus.ACTIVE.value or not u.phone:
                    continue
                seen_user_ids.add(u.id)
                results.append(
                    {
                        "id": u.id,
                        "config_id": cfg.id,
                        "source_type": "USER",
                        "name": cfg.label or u.name,
                        "role": u.role_rel.name if u.role_rel else u.role,
                        "masked_phone": _mask_phone(u.phone),
                        "has_phone": True,
                    }
                )
            elif cfg.target_type == "PHONE" and cfg.phone:
                results.append(
                    {
                        "id": -cfg.id,
                        "config_id": cfg.id,
                        "source_type": "PHONE",
                        "name": cfg.label,
                        "role": "Custom Phone",
                        "masked_phone": _mask_phone(cfg.phone),
                        "has_phone": True,
                    }
                )

        # 2. Role-based eligible approvers (pos.approve_otp permission or legacy Owner/Manager)
        role_users = self._get_role_eligible_approvers(db, branch)
        for u in role_users:
            if u.id in seen_user_ids:
                continue
            seen_user_ids.add(u.id)
            results.append(
                {
                    "id": u.id,
                    "config_id": None,
                    "source_type": "ROLE",
                    "name": u.name,
                    "role": u.role_rel.name if u.role_rel else u.role,
                    "masked_phone": _mask_phone(u.phone or ""),
                    "has_phone": True,
                }
            )
        return results

    def request_discount_otp(
        self, db: Session, current_user: User, payload: DiscountOtpRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        action = self._infer_otp_action(payload.reason)
        approver_user_id: int | None = None
        approver_name = ""
        approver_phone = ""

        if payload.approver_config_id:
            cfg = (
                db.query(PosOtpApproverConfig)
                .filter(
                    PosOtpApproverConfig.id == payload.approver_config_id,
                    PosOtpApproverConfig.restaurant_id == branch.restaurant_id,
                    PosOtpApproverConfig.branch_id == branch.id,
                    PosOtpApproverConfig.is_active == True,
                    PosOtpApproverConfig.is_deleted == False,
                )
                .first()
            )
            if not cfg:
                raise BadRequestException("Selected approver is not active for this branch")
            if not self._config_allows_action(cfg, action):
                raise AuthorizationException(f"Selected approver is not authorized for {action.replace('_', ' ').title()}")
            if cfg.target_type == "USER":
                u = cfg.user
                if not u or u.is_deleted or u.status != UserStatus.ACTIVE.value or not u.phone:
                    raise BadRequestException("Selected approver does not have a registered phone number")
                approver_user_id = u.id
                approver_name = cfg.label or u.name
                approver_phone = u.phone
            else:
                if not cfg.phone:
                    raise BadRequestException("Selected phone approver does not have a phone number")
                approver_user_id = None
                approver_name = cfg.label
                approver_phone = cfg.phone
        elif payload.approver_user_id:
            approver = (
                db.query(User)
                .filter(
                    User.id == payload.approver_user_id,
                    User.restaurant_id == branch.restaurant_id,
                    User.status == UserStatus.ACTIVE.value,
                    User.is_deleted == False,
                )
                .first()
            )
            if not approver or not approver.phone:
                raise BadRequestException("Selected approver does not have a registered phone number")

            # Authorize via explicit USER config OR role eligibility
            explicit_cfg = (
                db.query(PosOtpApproverConfig)
                .filter(
                    PosOtpApproverConfig.restaurant_id == branch.restaurant_id,
                    PosOtpApproverConfig.branch_id == branch.id,
                    PosOtpApproverConfig.target_type == "USER",
                    PosOtpApproverConfig.user_id == approver.id,
                    PosOtpApproverConfig.is_active == True,
                    PosOtpApproverConfig.is_deleted == False,
                )
                .first()
            )
            if explicit_cfg:
                if not self._config_allows_action(explicit_cfg, action):
                    raise AuthorizationException(
                        f"Selected approver is not authorized for {action.replace('_', ' ').title()}"
                    )
            else:
                eligible_ids = {u.id for u in self._get_role_eligible_approvers(db, branch)}
                if approver.id not in eligible_ids:
                    raise AuthorizationException("Selected user is not authorized to approve OTP requests for this branch")
            approver_user_id = approver.id
            approver_name = approver.name
            approver_phone = approver.phone
        else:
            raise BadRequestException("Please select an approver")

        now = datetime.now(timezone.utc)
        recent_q = db.query(DiscountApprovalRequest).filter(
            DiscountApprovalRequest.branch_id == branch.id,
            DiscountApprovalRequest.requested_by_id == current_user.id,
            DiscountApprovalRequest.status == "PENDING",
            DiscountApprovalRequest.is_deleted == False,
        )
        if approver_user_id is not None:
            recent_q = recent_q.filter(DiscountApprovalRequest.approver_user_id == approver_user_id)
        else:
            recent_q = recent_q.filter(DiscountApprovalRequest.approver_phone_snapshot == approver_phone)
        recent_pending = recent_q.order_by(DiscountApprovalRequest.created_at.desc()).first()
        if recent_pending and recent_pending.created_at:
            created_dt = (
                recent_pending.created_at
                if recent_pending.created_at.tzinfo
                else recent_pending.created_at.replace(tzinfo=timezone.utc)
            )
            if (now - created_dt) < timedelta(seconds=30):
                raise BadRequestException("Please wait 30 seconds before requesting another OTP code")
            recent_pending.status = "EXPIRED"

        otp = f"{secrets.randbelow(900000) + 100000}"
        req = DiscountApprovalRequest(
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            requested_by_id=current_user.id,
            approver_user_id=approver_user_id,
            approver_label_snapshot=approver_name,
            approver_phone_snapshot=approver_phone,
            otp_hash=_hash_otp(otp, branch.id),
            discount_type=payload.discount_type,
            discount_value=payload.discount_value,
            reason=payload.reason or "",
            status="PENDING",
            attempts=0,
            expires_at=now + timedelta(minutes=5),
        )
        db.add(req)
        db.commit()
        db.refresh(req)

        if action == "VOID_BILL":
            msg = f"POS Void Approval ({branch.name}): {current_user.name} requested to void a bill. Code: {otp} (valid 5 mins)."
        elif action == "REDUCE_PRINTED_ITEM":
            msg = f"POS Item Edit Approval ({branch.name}): {current_user.name} requested to reduce/remove a sent item. Code: {otp} (valid 5 mins)."
        else:
            desc = (
                f"{payload.discount_value}%"
                if payload.discount_type == "PERCENT"
                else f"Rs. {payload.discount_value}"
            )
            msg = f"POS Discount Approval ({branch.name}): {current_user.name} requested {desc} discount. Code: {otp} (valid 5 mins)."

        self._send_otp_sms_for_restaurant(db, branch.restaurant_id, approver_phone, msg)
        return {
            "approval_id": req.id,
            "approver_name": approver_name,
            "masked_phone": _mask_phone(approver_phone),
            "expires_at": req.expires_at.isoformat(),
        }

    def verify_discount_otp(
        self, db: Session, current_user: User, payload: DiscountOtpVerifyRequest
    ) -> dict:
        req = (
            db.query(DiscountApprovalRequest)
            .filter(
                DiscountApprovalRequest.id == payload.approval_id,
                DiscountApprovalRequest.is_deleted == False,
            )
            .first()
        )
        if not req:
            raise NotFoundException("Discount approval request not found")
        self._verify_branch_access(db, req.branch_id, current_user)

        if req.status != "PENDING":
            raise BadRequestException(f"Approval request is already {req.status}")

        now = datetime.now(timezone.utc)
        expires = req.expires_at if req.expires_at.tzinfo else req.expires_at.replace(tzinfo=timezone.utc)
        if now > expires:
            req.status = "EXPIRED"
            db.commit()
            raise BadRequestException("OTP has expired. Please request a new code.")

        if req.attempts >= 3:
            req.status = "EXPIRED"
            db.commit()
            raise BadRequestException("Maximum OTP attempts exceeded")

        expected_hash = _hash_otp(payload.otp_code.strip(), req.branch_id)
        if not hmac.compare_digest(expected_hash, req.otp_hash):
            req.attempts += 1
            db.commit()
            raise BadRequestException("Invalid OTP code")

        req.status = "APPROVED"
        req.approved_at = now
        db.commit()
        return {
            "approval_id": req.id,
            "status": req.status,
            "discount_type": req.discount_type,
            "discount_value": float(req.discount_value),
            "approved_by_id": req.approver_user_id,
            "approved_by_name": (
                req.approver_label_snapshot
                or (req.approver.name if req.approver else "")
            ),
        }

    # ----------------- POS Orders (Hold / Checkout / Sales) -----------------
    def _format_order(self, order: PosOrder, deductions: list[dict] | None = None) -> dict:
        return {
            "id": order.id,
            "order_number": order.order_number,
            "branch_id": order.branch_id,
            "menu_id": order.menu_id,
            "cashier_id": order.cashier_id,
            "customer_id": order.customer_id,
            "customer_name": order.customer.name if order.customer else None,
            "customer_phone": order.customer.phone if order.customer else None,
            "table_label": order.table_label or "",
            "status": order.status,
            "subtotal": float(order.subtotal),
            "discount_type": order.discount_type,
            "discount_value": float(order.discount_value),
            "discount_amount": float(order.discount_amount),
            "discount_reason": order.discount_reason,
            "discount_approved_by_id": order.discount_approved_by_id,
            "service_charge_percent": float(order.service_charge_percent or 0),
            "service_charge_amount": float(order.service_charge_amount or 0),
            "total_amount": float(order.total_amount),
            "payment_method": order.payment_method,
            "business_day_id": order.business_day_id,
            "business_date": order.business_date,
            "notes": order.notes or "",
            "paid_at": order.paid_at,
            "created_at": order.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": item.product_name_snapshot,
                    "product_type": item.product_type_snapshot,
                    "print_station": item.print_station_snapshot,
                    "unit_price": float(item.unit_price),
                    "quantity": item.quantity,
                    "printed_quantity": item.printed_quantity,
                    "pending_print_quantity": max(0, item.quantity - item.printed_quantity),
                    "notes": item.notes or "",
                    "modifiers": [
                        {
                            "id": m.id,
                            "modifier_option_id": m.modifier_option_id,
                            "modifier_group_name": m.modifier_group_name_snapshot,
                            "modifier_name": m.modifier_name_snapshot,
                            "unit_price": float(m.unit_price_snapshot),
                            "quantity": m.quantity,
                        }
                        for m in (item.modifiers or [])
                        if not m.is_deleted
                    ],
                }
                for item in order.items
                if not item.is_deleted
            ],
            "deductions": deductions or [],
        }

    @staticmethod
    def _modifier_signature(mods: list[tuple[int | None, int]]) -> tuple[tuple[int | None, int], ...]:
        return tuple(sorted(mods, key=lambda pair: (pair[0] or 0, pair[1])))

    def _build_order_items_and_subtotal(
        self,
        db: Session,
        branch_id: int,
        menu_id: int,
        items_input: list,
        existing_printed_map: dict[tuple[int, tuple, str], int] | None = None,
    ) -> tuple[list[PosOrderItem], Decimal]:
        printed_map = existing_printed_map or {}
        menu_items = (
            db.query(MenuItem)
            .filter(
                MenuItem.menu_id == menu_id,
                MenuItem.is_deleted == False,
            )
            .all()
        )
        price_by_product = {mi.product_id: Decimal(str(mi.price)) for mi in menu_items}

        order_items: list[PosOrderItem] = []
        subtotal = Decimal("0.00")

        for inp in items_input:
            prod = (
                db.query(Product)
                .filter(
                    Product.id == inp.product_id,
                    Product.branch_id == branch_id,
                    Product.is_deleted == False,
                )
                .first()
            )
            if not prod:
                raise NotFoundException(f"Product {inp.product_id} not found in branch")

            unit_price = price_by_product.get(prod.id, Decimal("0.00"))
            selected_mods_input = getattr(inp, "modifiers", None) or []

            # Resolve & validate modifiers attached to this product
            order_item_modifiers: list[PosOrderItemModifier] = []
            modifier_total_per_unit = Decimal("0.00")
            mod_sig_pairs: list[tuple[int | None, int]] = []

            if selected_mods_input or prod.modifier_group_links:
                linked_groups = [
                    lnk.modifier_group
                    for lnk in prod.modifier_group_links
                    if lnk.modifier_group and not lnk.modifier_group.is_deleted and lnk.modifier_group.is_active
                ]
                linked_group_ids = {g.id for g in linked_groups}
                selected_count_by_group: dict[int, int] = {}

                if selected_mods_input:
                    opt_ids = [m.modifier_option_id for m in selected_mods_input]
                    opts = (
                        db.query(ModifierOption)
                        .options(joinedload(ModifierOption.group))
                        .filter(
                            ModifierOption.id.in_(opt_ids),
                            ModifierOption.is_deleted == False,
                            ModifierOption.is_active == True,
                        )
                        .all()
                    )
                    opt_map = {o.id: o for o in opts}

                    for m_inp in selected_mods_input:
                        opt = opt_map.get(m_inp.modifier_option_id)
                        if not opt or not opt.group or opt.group.is_deleted or not opt.group.is_active:
                            raise BadRequestException(
                                f"Modifier option {m_inp.modifier_option_id} is invalid or inactive"
                            )
                        if opt.group.branch_id != branch_id or opt.group.id not in linked_group_ids:
                            raise BadRequestException(
                                f"Modifier '{opt.name}' is not available for product '{prod.name}'"
                            )
                        mod_price = Decimal(str(opt.price_delta or 0))
                        mod_qty = int(m_inp.quantity or 1)
                        modifier_total_per_unit += mod_price * Decimal(mod_qty)
                        selected_count_by_group[opt.group.id] = (
                            selected_count_by_group.get(opt.group.id, 0) + 1
                        )
                        mod_sig_pairs.append((opt.id, mod_qty))
                        order_item_modifiers.append(
                            PosOrderItemModifier(
                                modifier_option_id=opt.id,
                                modifier_group_name_snapshot=opt.group.name,
                                modifier_name_snapshot=opt.name,
                                unit_price_snapshot=mod_price,
                                quantity=mod_qty,
                            )
                        )

                for grp in linked_groups:
                    count = selected_count_by_group.get(grp.id, 0)
                    if grp.selection_type == "SINGLE" and count > 1:
                        raise BadRequestException(
                            f"Only 1 option may be selected for '{grp.name}'"
                        )
                    if count < grp.min_select:
                        raise BadRequestException(
                            f"Please select at least {grp.min_select} option(s) for '{grp.name}'"
                        )
                    if grp.max_select is not None and count > grp.max_select:
                        raise BadRequestException(
                            f"You can select at most {grp.max_select} option(s) for '{grp.name}'"
                        )

            subtotal += (unit_price + modifier_total_per_unit) * Decimal(inp.quantity)
            norm_note = (inp.notes or "").strip().lower()
            sig_key = (prod.id, self._modifier_signature(mod_sig_pairs), norm_note)
            stations = resolve_print_stations(prod, prod.category)
            order_items.append(
                PosOrderItem(
                    product_id=prod.id,
                    product_name_snapshot=prod.name,
                    product_type_snapshot=prod.product_type,
                    print_station_snapshot=",".join(stations),
                    unit_price=unit_price,
                    quantity=inp.quantity,
                    printed_quantity=min(inp.quantity, printed_map.get(sig_key, 0)),
                    notes=inp.notes or "",
                    modifiers=order_item_modifiers,
                )
            )
        return order_items, subtotal

    # ----------------- Business Day & EOD Closing -----------------
    def _format_business_day(self, day: PosBusinessDay) -> dict:
        return {
            "id": day.id,
            "branch_id": day.branch_id,
            "business_date": day.business_date,
            "status": day.status,
            "opened_at": day.opened_at,
            "opened_by_id": day.opened_by_id,
            "opening_cash": float(day.opening_cash or 0),
            "closed_at": day.closed_at,
            "closed_by_id": day.closed_by_id,
            "expected_cash": float(day.expected_cash or 0),
            "actual_cash": float(day.actual_cash) if day.actual_cash is not None else None,
            "cash_variance": float(day.cash_variance) if day.cash_variance is not None else None,
            "closing_notes": day.closing_notes or "",
        }

    def _auto_close_cutoff_utc(self, business_date: date) -> datetime:
        tz_name = settings.APP_TIMEZONE or "UTC"
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = timezone.utc
        cutoff_hour = int(settings.BUSINESS_DAY_AUTO_CLOSE_HOUR)
        local_cutoff = datetime.combine(
            business_date + timedelta(days=1),
            time(hour=cutoff_hour, minute=0, second=0),
            tzinfo=tz,
        )
        return local_cutoff.astimezone(timezone.utc)

    def _auto_close_day_if_expired(
        self,
        db: Session,
        day: PosBusinessDay,
        now_utc: datetime | None = None,
        commit: bool = True,
    ) -> bool:
        if not settings.BUSINESS_DAY_AUTO_CLOSE_ENABLED or day.status != "OPEN":
            return False
        current_utc = now_utc or datetime.now(timezone.utc)
        if current_utc.tzinfo is None:
            current_utc = current_utc.replace(tzinfo=timezone.utc)
        cutoff_utc = self._auto_close_cutoff_utc(day.business_date)
        if current_utc < cutoff_utc:
            return False

        paid_orders = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == day.branch_id,
                PosOrder.business_day_id == day.id,
                PosOrder.status == "PAID",
                PosOrder.is_deleted == False,
            )
            .all()
        )
        cash_sales = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "CASH"),
            Decimal("0.00"),
        )
        held_count = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == day.branch_id,
                PosOrder.status == "HELD",
                PosOrder.is_deleted == False,
            )
            .count()
        )
        expected_cash = Decimal(str(day.opening_cash or 0)) + cash_sales
        cutoff_hour = int(settings.BUSINESS_DAY_AUTO_CLOSE_HOUR)
        tz_name = settings.APP_TIMEZONE or "UTC"
        note = f"[AUTO-CLOSED at {cutoff_hour:02d}:00 {tz_name} cutoff — forgot EOD close]"
        if held_count > 0:
            note += f" ({held_count} unpaid HELD order(s) remained)"

        day.status = "CLOSED"
        day.closed_at = current_utc
        day.closed_by_id = None
        day.expected_cash = expected_cash
        day.actual_cash = None
        day.cash_variance = None
        day.closing_notes = f"{day.closing_notes}\n{note}".strip() if day.closing_notes else note

        if commit:
            db.commit()
            db.refresh(day)
        else:
            db.flush()
        logger.info(
            "Auto-closed expired POS business day id=%s branch_id=%s date=%s",
            day.id,
            day.branch_id,
            day.business_date,
        )
        return True

    def auto_close_expired_business_days(
        self, db: Session, now_utc: datetime | None = None
    ) -> int:
        if not settings.BUSINESS_DAY_AUTO_CLOSE_ENABLED:
            return 0
        open_days = (
            db.query(PosBusinessDay)
            .filter(
                PosBusinessDay.status == "OPEN",
                PosBusinessDay.is_deleted == False,
            )
            .all()
        )
        closed_count = 0
        for day in open_days:
            if self._auto_close_day_if_expired(db, day, now_utc=now_utc, commit=False):
                closed_count += 1
        if closed_count > 0:
            db.commit()
        return closed_count

    def _get_open_business_day(
        self, db: Session, branch_id: int, now_utc: datetime | None = None
    ) -> PosBusinessDay | None:
        open_day = (
            db.query(PosBusinessDay)
            .filter(
                PosBusinessDay.branch_id == branch_id,
                PosBusinessDay.status == "OPEN",
                PosBusinessDay.is_deleted == False,
            )
            .order_by(PosBusinessDay.opened_at.desc())
            .first()
        )
        if open_day and self._auto_close_day_if_expired(db, open_day, now_utc=now_utc, commit=True):
            return None
        return open_day

    def _get_or_open_business_day(
        self,
        db: Session,
        branch: Branch,
        current_user: User,
        business_date: date | None = None,
        opening_cash: Decimal = Decimal("0.00"),
    ) -> PosBusinessDay:
        open_day = self._get_open_business_day(db, branch.id)
        if open_day:
            return open_day
        target_date = business_date or datetime.now(timezone.utc).date()
        open_day = PosBusinessDay(
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            business_date=target_date,
            status="OPEN",
            opened_at=datetime.now(timezone.utc),
            opened_by_id=current_user.id,
            opening_cash=opening_cash,
            expected_cash=opening_cash,
        )
        db.add(open_day)
        db.flush()
        return open_day

    def get_current_business_day(
        self, db: Session, current_user: User, branch_id: int
    ) -> dict | None:
        self._verify_branch_access(db, branch_id, current_user)
        open_day = self._get_open_business_day(db, branch_id)
        return self._format_business_day(open_day) if open_day else None

    def open_business_day(
        self, db: Session, current_user: User, payload: BusinessDayOpenRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        open_day = self._get_open_business_day(db, branch.id)
        if open_day:
            return self._format_business_day(open_day)
        open_day = self._get_or_open_business_day(
            db,
            branch,
            current_user,
            business_date=payload.business_date,
            opening_cash=payload.opening_cash,
        )
        db.commit()
        db.refresh(open_day)
        return self._format_business_day(open_day)

    def close_business_day(
        self, db: Session, current_user: User, payload: BusinessDayCloseRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        open_day = self._get_open_business_day(db, branch.id)
        if not open_day:
            raise BadRequestException("No open business day found for this branch")

        held_count = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == branch.id,
                PosOrder.status == "HELD",
                PosOrder.is_deleted == False,
            )
            .count()
        )
        if held_count > 0 and not payload.force_close:
            raise BadRequestException(
                f"There are {held_count} unpaid HELD order(s). Settle or void them before closing the day, or confirm force close."
            )

        paid_orders = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == branch.id,
                PosOrder.business_day_id == open_day.id,
                PosOrder.status == "PAID",
                PosOrder.is_deleted == False,
            )
            .all()
        )
        gross = sum((Decimal(str(o.subtotal)) for o in paid_orders), Decimal("0.00"))
        discounts = sum((Decimal(str(o.discount_amount)) for o in paid_orders), Decimal("0.00"))
        service_charges = sum(
            (Decimal(str(o.service_charge_amount or 0)) for o in paid_orders), Decimal("0.00")
        )
        net = sum((Decimal(str(o.total_amount)) for o in paid_orders), Decimal("0.00"))
        cash_sales = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "CASH"),
            Decimal("0.00"),
        )
        card_sales = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "CARD"),
            Decimal("0.00"),
        )
        split_sales = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "SPLIT"),
            Decimal("0.00"),
        )

        expected_cash = Decimal(str(open_day.opening_cash or 0)) + cash_sales
        actual_cash = payload.actual_cash
        variance = (actual_cash - expected_cash) if actual_cash is not None else None

        open_day.status = "CLOSED"
        open_day.closed_at = datetime.now(timezone.utc)
        open_day.closed_by_id = current_user.id
        open_day.expected_cash = expected_cash
        open_day.actual_cash = actual_cash
        open_day.cash_variance = variance
        open_day.closing_notes = payload.closing_notes or ""

        db.commit()
        db.refresh(open_day)
        return {
            "business_day": self._format_business_day(open_day),
            "total_orders": len(paid_orders),
            "held_orders": held_count,
            "gross_sales": float(gross),
            "total_discounts": float(discounts),
            "service_charge_total": float(service_charges),
            "net_sales": float(net),
            "cash_sales": float(cash_sales),
            "card_sales": float(card_sales),
            "split_sales": float(split_sales),
            "expected_cash": float(expected_cash),
            "actual_cash": float(actual_cash) if actual_cash is not None else None,
            "cash_variance": float(variance) if variance is not None else None,
        }

    def list_business_days(
        self, db: Session, current_user: User, branch_id: int, limit: int = 30
    ) -> list[dict]:
        self._verify_branch_access(db, branch_id, current_user)
        # Lazily auto-close an expired open day before returning history
        self._get_open_business_day(db, branch_id)
        days = (
            db.query(PosBusinessDay)
            .filter(
                PosBusinessDay.branch_id == branch_id,
                PosBusinessDay.is_deleted == False,
            )
            .order_by(PosBusinessDay.opened_at.desc())
            .limit(limit)
            .all()
        )
        return [self._format_business_day(d) for d in days]

    def _resolve_service_charge_percent(
        self,
        db: Session,
        branch: Branch,
        menu_id: int,
        apply_service_charge_override: bool | None,
    ) -> Decimal:
        """Resolve effective service charge % for an order.

        Priority:
        1. Explicit per-bill override (`apply_service_charge` in payload)
        2. Menu setting (`Menu.apply_service_charge`, default True)
        """
        if apply_service_charge_override is False:
            return Decimal("0.00")
        if apply_service_charge_override is None:
            menu = (
                db.query(Menu.apply_service_charge)
                .filter(Menu.id == menu_id, Menu.branch_id == branch.id, Menu.is_deleted == False)
                .first()
            )
            if menu is not None and menu[0] is False:
                return Decimal("0.00")
        return Decimal(str(branch.service_charge_percent or 0))

    def _is_privileged_pos_user(self, current_user: User) -> bool:
        return current_user.role in (
            UserRole.RESTAURANT_OWNER.value,
            UserRole.BRANCH_MANAGER.value,
            UserRole.SUPER_ADMIN.value,
        )

    def _consume_pos_otp_approval(
        self,
        db: Session,
        branch_id: int,
        approval_id: int | None,
        required_prefix: str,
        missing_msg: str,
    ) -> DiscountApprovalRequest:
        if not approval_id:
            raise AuthorizationException(missing_msg)
        approval = (
            db.query(DiscountApprovalRequest)
            .filter(
                DiscountApprovalRequest.id == approval_id,
                DiscountApprovalRequest.branch_id == branch_id,
                DiscountApprovalRequest.is_deleted == False,
            )
            .first()
        )
        if not approval or approval.status != "APPROVED":
            raise BadRequestException("Manager OTP approval is not valid or not yet verified")
        if not (approval.reason or "").startswith(required_prefix):
            raise AuthorizationException(
                f"This OTP approval is not valid for this action (expected {required_prefix})"
            )
        approval.status = "USED"
        return approval

    def _check_printed_item_reductions(
        self,
        db: Session,
        order: PosOrder,
        branch_id: int,
        current_user: User,
        existing_printed: dict[tuple[int, tuple, str], int],
        new_items: list[PosOrderItem],
        approval_id: int | None,
        reduction_reason: str | None,
    ) -> None:
        if not existing_printed:
            return
        new_qty_by_key: dict[tuple[int, tuple, str], int] = {}
        for item in new_items:
            sig = self._modifier_signature(
                [(m.modifier_option_id, m.quantity) for m in (item.modifiers or []) if not m.is_deleted]
            )
            norm_note = (item.notes or "").strip().lower()
            key = (item.product_id, sig, norm_note)
            new_qty_by_key[key] = new_qty_by_key.get(key, 0) + item.quantity

        reduced_lines: list[str] = []
        for key, printed_qty in existing_printed.items():
            if printed_qty <= 0:
                continue
            new_qty = new_qty_by_key.get(key, 0)
            if new_qty < printed_qty:
                reduced_lines.append(f"product_id={key[0]} ({printed_qty}->{new_qty})")

        if not reduced_lines:
            return

        if not self._is_privileged_pos_user(current_user):
            self._consume_pos_otp_approval(
                db=db,
                branch_id=branch_id,
                approval_id=approval_id,
                required_prefix="REDUCE_PRINTED_ITEM:",
                missing_msg="Manager SMS OTP approval is required to reduce, remove, or edit an item already sent to kitchen/bar",
            )
        clean_reason = (reduction_reason or "").strip() or "Adjusted printed item"
        audit_note = f"[PRINTED ITEM REDUCED by {current_user.name}: {', '.join(reduced_lines)} — {clean_reason}]"
        order.notes = f"{order.notes}\n{audit_note}".strip() if order.notes else audit_note

    def hold_order(
        self, db: Session, current_user: User, payload: PosHoldOrderRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        existing_printed: dict[tuple[int, tuple, str], int] = {}

        if payload.order_id:
            order = (
                db.query(PosOrder)
                .filter(
                    PosOrder.id == payload.order_id,
                    PosOrder.branch_id == branch.id,
                    PosOrder.is_deleted == False,
                )
                .first()
            )
            if not order:
                raise NotFoundException("Held order not found")
            if order.status != "HELD":
                raise BadRequestException("Only HELD orders can be updated")

            for old_item in order.items:
                sig = self._modifier_signature(
                    [(m.modifier_option_id, m.quantity) for m in (old_item.modifiers or []) if not m.is_deleted]
                )
                norm_note = (old_item.notes or "").strip().lower()
                existing_printed[(old_item.product_id, sig, norm_note)] = old_item.printed_quantity

            new_items, subtotal = self._build_order_items_and_subtotal(
                db, branch.id, payload.menu_id, payload.items, existing_printed
            )
            self._check_printed_item_reductions(
                db=db,
                order=order,
                branch_id=branch.id,
                current_user=current_user,
                existing_printed=existing_printed,
                new_items=new_items,
                approval_id=payload.reduction_approval_id,
                reduction_reason=payload.reduction_reason,
            )
            order.items.clear()
        else:
            open_day = self._get_or_open_business_day(
                db, branch, current_user, business_date=payload.business_date
            )
            order = PosOrder(
                order_number=f"ORD-{uuid4().hex[:8].upper()}",
                restaurant_id=branch.restaurant_id,
                branch_id=branch.id,
                cashier_id=current_user.id,
                business_day_id=open_day.id,
                business_date=payload.business_date or open_day.business_date,
                status="HELD",
            )
            db.add(order)
            new_items, subtotal = self._build_order_items_and_subtotal(
                db, branch.id, payload.menu_id, payload.items, existing_printed
            )
        order.menu_id = payload.menu_id
        order.customer_id = payload.customer_id
        order.table_label = payload.table_label or ""
        order.notes = payload.notes or ""
        sc_pct = self._resolve_service_charge_percent(
            db, branch, payload.menu_id, payload.apply_service_charge
        )
        sc_amt = (subtotal * sc_pct / Decimal("100.00")).quantize(Decimal("0.01"))
        order.subtotal = subtotal
        order.service_charge_percent = sc_pct
        order.service_charge_amount = sc_amt
        order.total_amount = subtotal + sc_amt
        order.items = new_items

        db.commit()
        db.refresh(order)
        return self._format_order(order)

    def list_held_orders(self, db: Session, current_user: User, branch_id: int) -> list[dict]:
        self._verify_branch_access(db, branch_id, current_user)
        orders = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == branch_id,
                PosOrder.status == "HELD",
                PosOrder.is_deleted == False,
            )
            .order_by(PosOrder.updated_at.desc())
            .all()
        )
        return [self._format_order(o) for o in orders]

    def mark_order_printed(
        self, db: Session, current_user: User, order_id: int
    ) -> dict:
        order = (
            db.query(PosOrder)
            .filter(PosOrder.id == order_id, PosOrder.is_deleted == False)
            .first()
        )
        if not order:
            raise NotFoundException("Order not found")
        self._verify_branch_access(db, order.branch_id, current_user)

        for item in order.items:
            item.printed_quantity = item.quantity
        db.commit()
        db.refresh(order)
        return self._format_order(order)

    def void_order(
        self,
        db: Session,
        current_user: User,
        order_id: int,
        reason: str = "",
        approval_id: int | None = None,
    ) -> dict:
        order = (
            db.query(PosOrder)
            .filter(PosOrder.id == order_id, PosOrder.is_deleted == False)
            .first()
        )
        if not order:
            raise NotFoundException("Order not found")
        self._verify_branch_access(db, order.branch_id, current_user)
        if order.status == "VOIDED":
            raise BadRequestException("Order is already voided")

        if order.status == "PAID":
            clean_reason = (reason or "").strip()
            if len(clean_reason) < 2:
                raise BadRequestException("A void reason is required to void a checked-out bill")

            if order.business_day_id:
                bday = (
                    db.query(PosBusinessDay)
                    .filter(PosBusinessDay.id == order.business_day_id, PosBusinessDay.is_deleted == False)
                    .first()
                )
                if bday and bday.status != "OPEN":
                    raise BadRequestException(
                        "Cannot void a paid bill from a closed business day"
                    )

            is_privileged = current_user.role in (
                UserRole.RESTAURANT_OWNER.value,
                UserRole.BRANCH_MANAGER.value,
                UserRole.SUPER_ADMIN.value,
            )
            if not is_privileged:
                if not approval_id:
                    raise AuthorizationException(
                        "Manager OTP approval is required to void a checked-out bill"
                    )
                approval = (
                    db.query(DiscountApprovalRequest)
                    .filter(
                        DiscountApprovalRequest.id == approval_id,
                        DiscountApprovalRequest.branch_id == order.branch_id,
                        DiscountApprovalRequest.is_deleted == False,
                    )
                    .first()
                )
                if not approval or approval.status != "APPROVED":
                    raise BadRequestException("Manager OTP approval is not valid or not yet verified")
                if not (approval.reason or "").startswith("VOID_BILL:"):
                    raise AuthorizationException("This OTP approval is not valid for voiding a checked-out bill")
                approval.status = "USED"

            inventory_service.restore_inventory_for_voided_order(
                db=db,
                branch_id=order.branch_id,
                order_ref=order.order_number,
                commit=False,
            )
            order.status = "VOIDED"
            void_note = f"[VOIDED by {current_user.name}: {clean_reason}]"
            order.notes = f"{order.notes}\n{void_note}".strip() if order.notes else void_note
            db.flush()

            from app.services.finance_service import FinanceService

            sale_date = order.business_date or (
                order.paid_at.date() if order.paid_at else datetime.now(timezone.utc).date()
            )
            FinanceService().sync_pos_daily_sales(
                db=db,
                restaurant_id=order.restaurant_id,
                branch_id=order.branch_id,
                sale_date=sale_date,
                payment_method=order.payment_method or "CASH",
                user_id=current_user.id,
            )
        else:
            has_printed_items = any(
                (not it.is_deleted) and (it.printed_quantity or 0) > 0
                for it in (order.items or [])
            )
            if has_printed_items and not self._is_privileged_pos_user(current_user):
                clean_reason = (reason or "").strip()
                if len(clean_reason) < 2:
                    raise BadRequestException(
                        "A void reason is required to void a held bill with items already sent to kitchen/bar"
                    )
                self._consume_pos_otp_approval(
                    db=db,
                    branch_id=order.branch_id,
                    approval_id=approval_id,
                    required_prefix="VOID_BILL:",
                    missing_msg="Manager SMS OTP approval is required to void a held bill with items already sent to kitchen/bar",
                )
                void_note = f"[VOIDED HELD BILL by {current_user.name}: {clean_reason}]"
                order.notes = f"{order.notes}\n{void_note}".strip() if order.notes else void_note
            order.status = "VOIDED"

        db.commit()
        db.refresh(order)
        return self._format_order(order)

    def checkout_order(
        self, db: Session, current_user: User, payload: PosCheckoutRequest
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)

        # Idempotency guard
        if payload.idempotency_key:
            existing = (
                db.query(PosOrder)
                .filter(
                    PosOrder.idempotency_key == payload.idempotency_key,
                    PosOrder.branch_id == branch.id,
                )
                .first()
            )
            if existing:
                return self._format_order(existing)

        if payload.order_id:
            order = (
                db.query(PosOrder)
                .filter(
                    PosOrder.id == payload.order_id,
                    PosOrder.branch_id == branch.id,
                    PosOrder.is_deleted == False,
                )
                .first()
            )
            if not order:
                raise NotFoundException("Order not found")
            if order.status == "PAID":
                return self._format_order(order)
            existing_printed: dict[tuple[int, tuple, str], int] = {}
            for old_item in order.items:
                sig = self._modifier_signature(
                    [(m.modifier_option_id, m.quantity) for m in (old_item.modifiers or []) if not m.is_deleted]
                )
                norm_note = (old_item.notes or "").strip().lower()
                existing_printed[(old_item.product_id, sig, norm_note)] = old_item.printed_quantity

            order_items, subtotal = self._build_order_items_and_subtotal(
                db, branch.id, payload.menu_id, payload.items, existing_printed
            )
            if existing_printed:
                self._check_printed_item_reductions(
                    db=db,
                    order=order,
                    branch_id=branch.id,
                    current_user=current_user,
                    existing_printed=existing_printed,
                    new_items=order_items,
                    approval_id=payload.reduction_approval_id,
                    reduction_reason=payload.reduction_reason,
                )
            order.items.clear()
        else:
            existing_printed = {}
            open_day = self._get_or_open_business_day(
                db, branch, current_user, business_date=payload.business_date
            )
            order = PosOrder(
                order_number=f"INV-{uuid4().hex[:8].upper()}",
                restaurant_id=branch.restaurant_id,
                branch_id=branch.id,
                cashier_id=current_user.id,
                business_day_id=open_day.id,
                business_date=payload.business_date or open_day.business_date,
            )
            db.add(order)
            order_items, subtotal = self._build_order_items_and_subtotal(
                db, branch.id, payload.menu_id, payload.items, existing_printed
            )

        # Apply approved discount if provided
        discount_type = None
        discount_value = Decimal("0.00")
        discount_amount = Decimal("0.00")
        discount_reason = None
        discount_approved_by_id = None

        if payload.discount_approval_id:
            approval = (
                db.query(DiscountApprovalRequest)
                .filter(
                    DiscountApprovalRequest.id == payload.discount_approval_id,
                    DiscountApprovalRequest.branch_id == branch.id,
                    DiscountApprovalRequest.is_deleted == False,
                )
                .first()
            )
            if not approval or approval.status != "APPROVED":
                raise BadRequestException("Discount approval is not valid or not yet approved")
            if (approval.reason or "").startswith("VOID_BILL:"):
                raise AuthorizationException("A void-bill OTP approval cannot be used as a discount")

            discount_type = approval.discount_type
            discount_value = approval.discount_value
            discount_reason = approval.reason
            discount_approved_by_id = approval.approver_user_id

            if discount_type == "PERCENT":
                discount_amount = (subtotal * discount_value / Decimal("100.00")).quantize(
                    Decimal("0.01")
                )
            else:
                discount_amount = min(subtotal, discount_value)
            approval.status = "USED"

        net_after_discount = max(Decimal("0.00"), subtotal - discount_amount)
        sc_pct = self._resolve_service_charge_percent(
            db, branch, payload.menu_id, payload.apply_service_charge
        )
        sc_amt = (subtotal * sc_pct / Decimal("100.00")).quantize(Decimal("0.01"))
        total_amount = net_after_discount + sc_amt

        order.menu_id = payload.menu_id
        order.customer_id = payload.customer_id
        order.table_label = payload.table_label or ""
        order.notes = payload.notes or ""
        order.subtotal = subtotal
        order.discount_type = discount_type
        order.discount_value = discount_value
        order.discount_amount = discount_amount
        order.discount_reason = discount_reason
        order.discount_approved_by_id = discount_approved_by_id
        order.service_charge_percent = sc_pct
        order.service_charge_amount = sc_amt
        order.total_amount = total_amount
        order.payment_method = payload.payment_method
        order.idempotency_key = payload.idempotency_key
        order.status = "PAID"
        order.paid_at = datetime.now(timezone.utc)
        if not order.business_day_id:
            open_day = self._get_or_open_business_day(
                db, branch, current_user, business_date=payload.business_date
            )
            order.business_day_id = open_day.id
            order.business_date = payload.business_date or open_day.business_date
        elif not order.business_date:
            order.business_date = payload.business_date or order.paid_at.date()
        order.items = order_items

        db.flush()

        # Atomic inventory deduction (food recipes, beverage recipes, direct resale, modifiers)
        deductions = inventory_service.deduct_inventory_for_order(
            db=db,
            branch_id=branch.id,
            order_items=[
                {
                    "product_id": i.product_id,
                    "quantity": i.quantity,
                    "modifiers": [
                        {"modifier_option_id": m.modifier_option_id, "quantity": m.quantity}
                        for m in (i.modifiers or [])
                        if m.modifier_option_id is not None
                    ],
                }
                for i in order_items
            ],
            order_ref=order.order_number,
            commit=False,
        )

        from app.services.finance_service import FinanceService

        FinanceService().sync_pos_daily_sales(
            db=db,
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            sale_date=order.business_date or order.paid_at.date(),
            payment_method=order.payment_method or "CASH",
            user_id=current_user.id,
        )

        db.commit()
        db.refresh(order)
        return self._format_order(order, deductions=deductions)

    def list_voided_orders(
        self,
        db: Session,
        current_user: User,
        branch_id: int | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        include_held: bool = False,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[int, list[dict]]:
        query = db.query(PosOrder).filter(
            PosOrder.status == "VOIDED",
            PosOrder.is_deleted == False,
        )
        if not include_held:
            query = query.filter(PosOrder.paid_at.isnot(None))
        if branch_id:
            self._verify_branch_access(db, branch_id, current_user)
            query = query.filter(PosOrder.branch_id == branch_id)
        else:
            rest_id = self._get_restaurant_id(current_user)
            query = query.filter(PosOrder.restaurant_id == rest_id)

        if date_from:
            query = query.filter(
                or_(
                    PosOrder.business_date >= date_from,
                    (PosOrder.business_date.is_(None))
                    & (PosOrder.updated_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc)),
                )
            )
        if date_to:
            query = query.filter(
                or_(
                    PosOrder.business_date <= date_to,
                    (PosOrder.business_date.is_(None))
                    & (PosOrder.updated_at <= datetime.combine(date_to, time.max, tzinfo=timezone.utc)),
                )
            )

        total = query.count()
        orders = query.order_by(PosOrder.updated_at.desc()).offset(skip).limit(limit).all()
        return total, [self._format_order(o) for o in orders]

    def get_sales_summary(
        self,
        db: Session,
        current_user: User,
        branch_id: int,
        date_from: date | None = None,
        date_to: date | None = None,
        skip: int = 0,
        limit: int | None = None,
    ) -> dict:
        self._verify_branch_access(db, branch_id, current_user)
        today = datetime.now(timezone.utc).date()

        if date_from is None and date_to is None:
            open_day = self._get_open_business_day(db, branch_id)
            if open_day:
                start_date = open_day.business_date
                end_date = open_day.business_date
                paid_orders = (
                    db.query(PosOrder)
                    .filter(
                        PosOrder.branch_id == branch_id,
                        PosOrder.business_day_id == open_day.id,
                        PosOrder.status == "PAID",
                        PosOrder.is_deleted == False,
                    )
                    .order_by(PosOrder.paid_at.desc())
                    .all()
                )
            else:
                start_date = today
                end_date = today
                start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
                end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
                paid_orders = (
                    db.query(PosOrder)
                    .filter(
                        PosOrder.branch_id == branch_id,
                        PosOrder.status == "PAID",
                        or_(
                            PosOrder.business_date == start_date,
                            (PosOrder.business_date.is_(None))
                            & (PosOrder.paid_at >= start_dt)
                            & (PosOrder.paid_at <= end_dt),
                        ),
                        PosOrder.is_deleted == False,
                    )
                    .order_by(PosOrder.paid_at.desc())
                    .all()
                )
        else:
            start_date = date_from or today
            end_date = date_to or start_date
            start_dt = datetime.combine(start_date, time.min, tzinfo=timezone.utc)
            end_dt = datetime.combine(end_date, time.max, tzinfo=timezone.utc)
            paid_orders = (
                db.query(PosOrder)
                .filter(
                    PosOrder.branch_id == branch_id,
                    PosOrder.status == "PAID",
                    or_(
                        (PosOrder.business_date >= start_date) & (PosOrder.business_date <= end_date),
                        (PosOrder.business_date.is_(None))
                        & (PosOrder.paid_at >= start_dt)
                        & (PosOrder.paid_at <= end_dt),
                    ),
                    PosOrder.is_deleted == False,
                )
                .order_by(PosOrder.paid_at.desc())
                .all()
            )
        held_count = (
            db.query(PosOrder)
            .filter(
                PosOrder.branch_id == branch_id,
                PosOrder.status == "HELD",
                PosOrder.is_deleted == False,
            )
            .count()
        )

        gross = sum((Decimal(str(o.subtotal)) for o in paid_orders), Decimal("0.00"))
        discounts = sum((Decimal(str(o.discount_amount)) for o in paid_orders), Decimal("0.00"))
        net = sum((Decimal(str(o.total_amount)) for o in paid_orders), Decimal("0.00"))
        cash = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "CASH"),
            Decimal("0.00"),
        )
        card = sum(
            (Decimal(str(o.total_amount)) for o in paid_orders if o.payment_method == "CARD"),
            Decimal("0.00"),
        )

        food_sales = Decimal("0.00")
        bev_sales = Decimal("0.00")
        for o in paid_orders:
            for item in o.items:
                line_total = Decimal(str(item.unit_price)) * Decimal(item.quantity)
                if item.product_type_snapshot == "BEVERAGE":
                    bev_sales += line_total
                else:
                    food_sales += line_total

        paged_orders = (
            paid_orders[skip : skip + limit] if limit is not None else paid_orders
        )

        return {
            "date_from": start_date,
            "date_to": end_date,
            "total_orders": len(paid_orders),
            "held_orders": held_count,
            "gross_sales": float(gross),
            "total_discounts": float(discounts),
            "net_sales": float(net),
            "cash_sales": float(cash),
            "card_sales": float(card),
            "food_sales": float(food_sales),
            "beverage_sales": float(bev_sales),
            "orders_skip": skip,
            "orders_limit": limit,
            "orders": [self._format_order(o) for o in paged_orders],
        }
