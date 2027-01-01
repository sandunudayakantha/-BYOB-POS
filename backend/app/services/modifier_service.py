from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy.orm import Session, joinedload
from app.core.exceptions import AuthorizationException, BadRequestException, NotFoundException
from app.models.branch import Branch
from app.models.enums import UserRole
from app.models.inventory import InventoryItem, UnitOfMeasure
from app.models.modifier import ModifierGroup, ModifierOption, ProductModifierGroup
from app.models.product import Product
from app.models.user import User
from app.schemas.modifier import (
    ModifierGroupCreate,
    ModifierGroupUpdate,
    ModifierOptionCreate,
    ModifierOptionUpdate,
)


class ModifierService:
    def _verify_branch_access(self, db: Session, branch_id: int, current_user: User) -> Branch:
        branch = (
            db.query(Branch)
            .filter(Branch.id == branch_id, Branch.is_deleted == False)
            .first()
        )
        if not branch:
            raise NotFoundException("Branch not found")
        if current_user.role != UserRole.SUPER_ADMIN.value:
            if branch.restaurant_id != current_user.restaurant_id:
                raise AuthorizationException("You do not have access to this branch")
        return branch

    def _validate_inventory_refs(
        self,
        db: Session,
        restaurant_id: int,
        branch_id: int,
        inventory_item_id: int | None,
        uom_id: int | None,
        quantity: Decimal | None,
    ) -> None:
        if inventory_item_id is None:
            return
        if uom_id is None or quantity is None or quantity <= Decimal("0"):
            raise BadRequestException(
                "uom_id and positive quantity are required when linking an inventory item"
            )
        inv = (
            db.query(InventoryItem)
            .filter(
                InventoryItem.id == inventory_item_id,
                InventoryItem.branch_id == branch_id,
                InventoryItem.is_deleted == False,
            )
            .first()
        )
        if not inv:
            raise NotFoundException(f"Inventory item {inventory_item_id} not found in branch")
        uom = (
            db.query(UnitOfMeasure)
            .filter(
                UnitOfMeasure.id == uom_id,
                UnitOfMeasure.restaurant_id == restaurant_id,
                UnitOfMeasure.is_deleted == False,
            )
            .first()
        )
        if not uom:
            raise NotFoundException(f"Unit of measure {uom_id} not found")

    def format_option(self, opt: ModifierOption) -> dict:
        return {
            "id": opt.id,
            "modifier_group_id": opt.modifier_group_id,
            "name": opt.name,
            "price_delta": float(opt.price_delta or 0),
            "inventory_item_id": opt.inventory_item_id,
            "inventory_item_name": opt.inventory_item.name if opt.inventory_item else None,
            "uom_id": opt.uom_id,
            "uom_symbol": opt.uom.symbol if opt.uom else None,
            "quantity": float(opt.quantity) if opt.quantity is not None else None,
            "wastage_factor_percent": float(opt.wastage_factor_percent or 0),
            "sort_order": opt.sort_order,
            "is_active": opt.is_active,
        }

    def format_group(self, group: ModifierGroup, active_options_only: bool = False) -> dict:
        opts = [
            o
            for o in group.options
            if not o.is_deleted and (not active_options_only or o.is_active)
        ]
        return {
            "id": group.id,
            "restaurant_id": group.restaurant_id,
            "branch_id": group.branch_id,
            "name": group.name,
            "selection_type": group.selection_type,
            "min_select": group.min_select,
            "max_select": group.max_select,
            "sort_order": group.sort_order,
            "is_active": group.is_active,
            "options": [self.format_option(o) for o in opts],
            "linked_product_ids": [link.product_id for link in group.product_links],
        }

    def list_groups(self, db: Session, current_user: User, branch_id: int) -> list[dict]:
        self._verify_branch_access(db, branch_id, current_user)
        groups = (
            db.query(ModifierGroup)
            .options(
                joinedload(ModifierGroup.options).joinedload(ModifierOption.inventory_item),
                joinedload(ModifierGroup.options).joinedload(ModifierOption.uom),
                joinedload(ModifierGroup.product_links),
            )
            .filter(
                ModifierGroup.branch_id == branch_id,
                ModifierGroup.is_deleted == False,
            )
            .order_by(ModifierGroup.sort_order.asc(), ModifierGroup.id.asc())
            .all()
        )
        return [self.format_group(g) for g in groups]

    def create_group(
        self, db: Session, current_user: User, payload: ModifierGroupCreate
    ) -> dict:
        branch = self._verify_branch_access(db, payload.branch_id, current_user)
        group = ModifierGroup(
            restaurant_id=branch.restaurant_id,
            branch_id=branch.id,
            name=payload.name,
            selection_type=payload.selection_type,
            min_select=payload.min_select,
            max_select=payload.max_select,
            sort_order=payload.sort_order,
            is_active=payload.is_active,
        )
        db.add(group)
        db.flush()

        for opt in payload.options:
            self._validate_inventory_refs(
                db,
                branch.restaurant_id,
                branch.id,
                opt.inventory_item_id,
                opt.uom_id,
                opt.quantity,
            )
            db.add(
                ModifierOption(
                    modifier_group_id=group.id,
                    name=opt.name,
                    price_delta=opt.price_delta,
                    inventory_item_id=opt.inventory_item_id,
                    uom_id=opt.uom_id,
                    quantity=opt.quantity,
                    wastage_factor_percent=opt.wastage_factor_percent,
                    sort_order=opt.sort_order,
                    is_active=opt.is_active,
                )
            )
        db.commit()
        db.refresh(group)
        return self.format_group(group)

    def update_group(
        self, db: Session, current_user: User, group_id: int, payload: ModifierGroupUpdate
    ) -> dict:
        group = (
            db.query(ModifierGroup)
            .filter(ModifierGroup.id == group_id, ModifierGroup.is_deleted == False)
            .first()
        )
        if not group:
            raise NotFoundException("Modifier group not found")
        self._verify_branch_access(db, group.branch_id, current_user)

        data = payload.model_dump(exclude_unset=True)
        for field, val in data.items():
            setattr(group, field, val)

        if group.selection_type == "SINGLE":
            group.max_select = 1
            if group.min_select > 1:
                raise BadRequestException("min_select cannot exceed 1 for SINGLE selection groups")
        elif group.max_select is not None and group.min_select > group.max_select:
            raise BadRequestException("min_select cannot be greater than max_select")

        db.commit()
        db.refresh(group)
        return self.format_group(group)

    def delete_group(self, db: Session, current_user: User, group_id: int) -> None:
        group = (
            db.query(ModifierGroup)
            .filter(ModifierGroup.id == group_id, ModifierGroup.is_deleted == False)
            .first()
        )
        if not group:
            raise NotFoundException("Modifier group not found")
        self._verify_branch_access(db, group.branch_id, current_user)
        now = datetime.now(timezone.utc)
        group.is_deleted = True
        group.deleted_at = now
        group.is_active = False
        db.commit()

    def add_option(
        self, db: Session, current_user: User, group_id: int, payload: ModifierOptionCreate
    ) -> dict:
        group = (
            db.query(ModifierGroup)
            .filter(ModifierGroup.id == group_id, ModifierGroup.is_deleted == False)
            .first()
        )
        if not group:
            raise NotFoundException("Modifier group not found")
        self._verify_branch_access(db, group.branch_id, current_user)
        self._validate_inventory_refs(
            db,
            group.restaurant_id,
            group.branch_id,
            payload.inventory_item_id,
            payload.uom_id,
            payload.quantity,
        )
        opt = ModifierOption(
            modifier_group_id=group.id,
            name=payload.name,
            price_delta=payload.price_delta,
            inventory_item_id=payload.inventory_item_id,
            uom_id=payload.uom_id,
            quantity=payload.quantity,
            wastage_factor_percent=payload.wastage_factor_percent,
            sort_order=payload.sort_order,
            is_active=payload.is_active,
        )
        db.add(opt)
        db.commit()
        db.refresh(opt)
        return self.format_option(opt)

    def update_option(
        self, db: Session, current_user: User, option_id: int, payload: ModifierOptionUpdate
    ) -> dict:
        opt = (
            db.query(ModifierOption)
            .filter(ModifierOption.id == option_id, ModifierOption.is_deleted == False)
            .first()
        )
        if not opt:
            raise NotFoundException("Modifier option not found")
        group = opt.group
        self._verify_branch_access(db, group.branch_id, current_user)

        data = payload.model_dump(exclude_unset=True)
        for field, val in data.items():
            setattr(opt, field, val)

        if opt.inventory_item_id is None:
            opt.uom_id = None
            opt.quantity = None
        else:
            self._validate_inventory_refs(
                db,
                group.restaurant_id,
                group.branch_id,
                opt.inventory_item_id,
                opt.uom_id,
                opt.quantity,
            )

        db.commit()
        db.refresh(opt)
        return self.format_option(opt)

    def delete_option(self, db: Session, current_user: User, option_id: int) -> None:
        opt = (
            db.query(ModifierOption)
            .filter(ModifierOption.id == option_id, ModifierOption.is_deleted == False)
            .first()
        )
        if not opt:
            raise NotFoundException("Modifier option not found")
        self._verify_branch_access(db, opt.group.branch_id, current_user)
        opt.is_deleted = True
        opt.deleted_at = datetime.now(timezone.utc)
        opt.is_active = False
        db.commit()

    def get_product_modifier_groups(
        self, db: Session, current_user: User, product_id: int
    ) -> list[dict]:
        product = (
            db.query(Product)
            .filter(Product.id == product_id, Product.is_deleted == False)
            .first()
        )
        if not product:
            raise NotFoundException("Product not found")
        self._verify_branch_access(db, product.branch_id, current_user)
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
            .filter(ProductModifierGroup.product_id == product.id)
            .order_by(ProductModifierGroup.sort_order.asc(), ProductModifierGroup.id.asc())
            .all()
        )
        return [
            self.format_group(link.modifier_group)
            for link in links
            if link.modifier_group and not link.modifier_group.is_deleted
        ]

    def assign_product_modifier_groups(
        self,
        db: Session,
        current_user: User,
        product_id: int,
        modifier_group_ids: list[int],
    ) -> list[dict]:
        product = (
            db.query(Product)
            .filter(Product.id == product_id, Product.is_deleted == False)
            .first()
        )
        if not product:
            raise NotFoundException("Product not found")
        self._verify_branch_access(db, product.branch_id, current_user)

        unique_ids: list[int] = []
        for gid in modifier_group_ids:
            if gid not in unique_ids:
                unique_ids.append(gid)

        if unique_ids:
            valid_groups = (
                db.query(ModifierGroup)
                .filter(
                    ModifierGroup.id.in_(unique_ids),
                    ModifierGroup.branch_id == product.branch_id,
                    ModifierGroup.is_deleted == False,
                )
                .all()
            )
            valid_ids = {g.id for g in valid_groups}
            missing = [gid for gid in unique_ids if gid not in valid_ids]
            if missing:
                raise NotFoundException(f"Modifier group(s) not found in branch: {missing}")

        db.query(ProductModifierGroup).filter(
            ProductModifierGroup.product_id == product.id
        ).delete(synchronize_session=False)

        for idx, gid in enumerate(unique_ids):
            db.add(
                ProductModifierGroup(
                    product_id=product.id,
                    modifier_group_id=gid,
                    sort_order=idx,
                )
            )
        db.commit()
        return self.get_product_modifier_groups(db, current_user, product.id)


modifier_service = ModifierService()
